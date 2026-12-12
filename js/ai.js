(function (root) {
  'use strict';

  const App = (root.App = root.App || {});
  const utils = App.utils;

  function normalizeForMatch(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Match raw handwritten name against active employees (handles exact, accentless, abbreviations, initials)
   */
  function fuzzyMatchEmployee(rawName, employeeIdHint, employees) {
    if (employeeIdHint) {
      const byId = employees.find(function (e) { return e.id === employeeIdHint; });
      if (byId) return byId;
    }
    const normRaw = normalizeForMatch(rawName);
    if (!normRaw) return null;

    // 1. Exact accentless match
    for (let i = 0; i < employees.length; i++) {
      if (normalizeForMatch(employees[i].name) === normRaw) return employees[i];
    }
    // 2. Substring or token overlap (e.g. "An" vs "Nguyễn An", "NV1" vs "Nhân viên 1")
    for (let i = 0; i < employees.length; i++) {
      const normEmp = normalizeForMatch(employees[i].name);
      if (normEmp.indexOf(normRaw) !== -1 || normRaw.indexOf(normEmp) !== -1) {
        return employees[i];
      }
      const tokens = normEmp.split(' ');
      const initials = tokens.map(function (t) { return t.charAt(0); }).join('');
      if (initials && initials === normRaw.replace(/\s/g, '')) return employees[i];
      if (tokens[tokens.length - 1] === normRaw) return employees[i];
    }
    // 3. Number shortcut ("nv 1", "1", "so 2")
    const numMatch = normRaw.match(/(?:nv|nhan vien|so)?\s*(\d+)/);
    if (numMatch) {
      const idx = parseInt(numMatch[1], 10) - 1;
      if (idx >= 0 && idx < employees.length) return employees[idx];
    }
    return null;
  }

  function fileToResizedBase64(file, maxDim) {
    const limit = maxDim || 1600;
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function () {
        reject(new Error('Không thể đọc tệp ảnh đã chọn.'));
      };
      reader.onload = function () {
        const dataUrl = reader.result;
        const img = new Image();
        img.onerror = function () {
          reject(new Error('Tệp không phải hình ảnh hợp lệ.'));
        };
        img.onload = function () {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > limit || h > limit) {
            if (w >= h) {
              h = Math.round((h * limit) / w);
              w = limit;
            } else {
              w = Math.round((w * limit) / h);
              h = limit;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const outDataUrl = canvas.toDataURL('image/jpeg', 0.86);
          const base64 = outDataUrl.split(',')[1];
          resolve({
            base64: base64,
            mimeType: 'image/jpeg',
            previewUrl: outDataUrl
          });
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function extractJsonFromText(text) {
    if (!text) throw new Error('Gemini không trả về nội dung.');
    let clean = text.trim();
    const fence = clean.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence && fence[1]) {
      clean = fence[1].trim();
    }
    try {
      return JSON.parse(clean);
    } catch (e) {
      const firstBrace = clean.indexOf('{');
      const lastBrace = clean.lastIndexOf('}');
      if (firstBrace >= 0 && lastBrace > firstBrace) {
        return JSON.parse(clean.slice(firstBrace, lastBrace + 1));
      }
      throw new Error('Không phân tích được JSON từ kết quả AI: ' + clean.slice(0, 140));
    }
  }

  async function scanLedgerImage(file, employees, defaultDate, aiConfig) {
    const apiKey = (aiConfig && aiConfig.apiKey ? aiConfig.apiKey : '').trim();
    const model = (aiConfig && aiConfig.model) || 'gemini-2.5-flash';
    if (!apiKey) {
      throw new Error('Chưa cài đặt Gemini API Key. Vui lòng nhập API Key trước khi quét ảnh.');
    }

    const imgData = await fileToResizedBase64(file, 1600);
    const activeEmps = employees.filter(function (e) { return !e.isHidden; });
    const empListText = activeEmps
      .map(function (e, idx) {
        return idx + 1 + '. id="' + e.id + '", tên="' + e.name + '"';
      })
      .join('\n');

    const prompt =
      'Bạn là trợ lý kế toán đọc ảnh chụp sổ tay ghi doanh thu hàng ngày bằng tiếng Việt (đơn vị tiền tệ PLN).\n' +
      'Danh sách nhân viên hiện có:\n' +
      empListText +
      '\n\nNgày mặc định đang chọn trên sổ: ' +
      defaultDate +
      '\n\nQUY ƯỚC KÝ HIỆU RẤT QUAN TRỌNG TRÊN SỔ TAY:\n' +
      '- Số tiền được KHOANH TRÒN (vòng tròn bao quanh số) = Tiền làm / Doanh thu của nhân viên (trường "revenue").\n' +
      '- Số tiền được ĐÁNH DẤU Ô VUÔNG (khung vuông / chữ nhật bao quanh số) = Tiền TIP của khách cho riêng nhân viên (trường "tip").\n' +
      '- Nếu cùng một nhân viên có nhiều số khoanh tròn trong ngày, hãy cộng vào revenue; nếu có nhiều ô vuông, hãy cộng vào tip (và ghi chú lại chi tiết trong "note").\n' +
      '- Nếu số không có khung nhưng nằm ở cột Doanh thu thì đưa vào "revenue"; nằm ở cột Tip thì đưa vào "tip".\n\n' +
      'Quy tắc khác:\n' +
      '1. Đối chiếu tên nhân viên trong ảnh (kể cả viết tắt, không dấu hoặc hơi lệch chữ) với đúng employeeId trong danh sách trên. Nếu không khớp chắc chắn, đặt employeeId = null và giữ nguyên rawNameInImage.\n' +
      '2. Tất cả số tiền phải là số nguyên PLN (ví dụ: 6.000 -> 6000, 1.250 -> 1250, 50 -> 50). Không dùng số thập phân.\n' +
      '3. Nếu ghi "nghỉ", "off", "vắng", "không làm" thì isOffDay = true và revenue = null.\n' +
      '4. Nếu có ghi thưởng, phạt, tạm ứng thì tách vào bonus/bonusReason, penalty/penaltyReason, advance.\n' +
      '5. Nếu thấy ngày tháng rõ ràng trên trang sổ, điền detectedDate theo định dạng YYYY-MM-DD (năm mặc định ' +
      defaultDate.slice(0, 4) +
      '), nếu không thấy thì để null.\n' +
      '6. Trả về DUY NHẤT JSON đúng cấu trúc sau:\n' +
      '{\n' +
      '  "detectedDate": "YYYY-MM-DD hoặc null",\n' +
      '  "summaryNote": "ghi chú tổng quan ngắn gọn về ảnh (nêu rõ số khoanh tròn / ô vuông đã thấy)",\n' +
      '  "items": [\n' +
      '    {\n' +
      '      "employeeId": "emp_1 hoặc null",\n' +
      '      "rawNameInImage": "tên đọc được trong ảnh",\n' +
      '      "revenue": 0,\n' +
      '      "tip": 0,\n' +
      '      "isOffDay": false,\n' +
      '      "bonus": 0,\n' +
      '      "bonusReason": "",\n' +
      '      "penalty": 0,\n' +
      '      "penaltyReason": "",\n' +
      '      "advance": 0,\n' +
      '      "note": ""\n' +
      '    }\n' +
      '  ]\n' +
      '}';

    const endpoint =
      'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) +
      ':generateContent?key=' +
      encodeURIComponent(apiKey);

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: imgData.mimeType,
                  data: imgData.base64
                }
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json'
        }
      })
    });

    const json = await response.json();
    if (!response.ok) {
      const msg =
        (json && json.error && json.error.message) ||
        'Lỗi gọi Gemini API (HTTP ' + response.status + ')';
      throw new Error(msg);
    }

    const candidateText =
      json &&
      json.candidates &&
      json.candidates[0] &&
      json.candidates[0].content &&
      json.candidates[0].content.parts &&
      json.candidates[0].content.parts[0] &&
      json.candidates[0].content.parts[0].text;

    const parsed = extractJsonFromText(candidateText);
    const detectedDate =
      parsed.detectedDate && utils.parseISODate(parsed.detectedDate)
        ? parsed.detectedDate
        : defaultDate;

    const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
    const normalizedItems = rawItems.map(function (it) {
      const matchedEmp = fuzzyMatchEmployee(it.rawNameInImage, it.employeeId, activeEmps);
      const isOff = Boolean(it.isOffDay);
      const rev = isOff
        ? null
        : it.revenue !== null && it.revenue !== undefined
        ? Math.max(0, Math.trunc(Number(it.revenue) || 0))
        : 0;
      const tip = Math.max(0, Math.trunc(Number(it.tip) || 0));
      return {
        checked: true,
        employeeId: matchedEmp ? matchedEmp.id : '',
        rawNameInImage: it.rawNameInImage || '',
        isOffDay: isOff,
        revenue: rev,
        tip: tip,
        bonus: Math.max(0, Math.trunc(Number(it.bonus) || 0)),
        bonusReason: it.bonusReason || '',
        penalty: Math.max(0, Math.trunc(Number(it.penalty) || 0)),
        penaltyReason: it.penaltyReason || '',
        advance: Math.max(0, Math.trunc(Number(it.advance) || 0)),
        note: it.note || ''
      };
    });

    return {
      previewUrl: imgData.previewUrl,
      detectedDate: detectedDate,
      summaryNote: parsed.summaryNote || '',
      items: normalizedItems
    };
  }

  async function testGeminiApiKey(apiKey, model) {
    const key = (apiKey || '').trim();
    if (!key) throw new Error('Vui lòng nhập API Key.');
    const m = model || 'gemini-2.5-flash';
    const endpoint =
      'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(m) +
      ':generateContent?key=' +
      encodeURIComponent(key);

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: 'Trả lời đúng 1 từ: OK' }] }],
        generationConfig: { maxOutputTokens: 16 }
      })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error((data && data.error && data.error.message) || 'API Key không hợp lệ.');
    }
    return true;
  }

  App.ai = {
    fuzzyMatchEmployee: fuzzyMatchEmployee,
    scanLedgerImage: scanLedgerImage,
    testGeminiApiKey: testGeminiApiKey
  };
})(typeof window !== 'undefined' ? window : globalThis);

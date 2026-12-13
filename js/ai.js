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

  const DEFAULT_MAX_IMAGE_DIM = 1600;
  const DEFAULT_JPEG_QUALITY = 0.85;

  function fileToResizedBase64(file, maxDim, quality) {
    const limit = typeof maxDim === 'number' && maxDim > 0 ? maxDim : DEFAULT_MAX_IMAGE_DIM;
    const jpegQuality =
      typeof quality === 'number' && quality > 0 && quality <= 1 ? quality : DEFAULT_JPEG_QUALITY;

    return new Promise(function (resolve, reject) {
      if (!file) {
        reject(new Error('Không tìm thấy tệp ảnh đầu vào.'));
        return;
      }

      const canUseObjectUrl =
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
      let objectUrl = null;

      function cleanup() {
        if (objectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
          try {
            URL.revokeObjectURL(objectUrl);
          } catch (e) {
            // ignore revoke errors
          }
          objectUrl = null;
        }
      }

      function processImageSource(src) {
        const img = new Image();
        img.onerror = function () {
          cleanup();
          reject(new Error('Tệp không phải hình ảnh hợp lệ.'));
        };
        img.onload = function () {
          try {
            const origW = img.naturalWidth || img.width;
            const origH = img.naturalHeight || img.height;
            let w = origW;
            let h = origH;

            // Keep aspect ratio; shrink longest edge to at most limit (1600px), keep original if smaller.
            if (w > limit || h > limit) {
              if (w >= h) {
                h = Math.max(1, Math.round((h * limit) / w));
                w = limit;
              } else {
                w = Math.max(1, Math.round((w * limit) / h));
                h = limit;
              }
            }

            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              throw new Error('Trình duyệt không hỗ trợ HTML5 Canvas 2D.');
            }
            // White backdrop ensures transparent PNG/WebP areas stay legible in JPEG output.
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);

            const outDataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
            const base64 = outDataUrl.split(',')[1] || '';
            const compressedBytes = Math.round((base64.length * 3) / 4);
            cleanup();
            resolve({
              base64: base64,
              mimeType: 'image/jpeg',
              previewUrl: outDataUrl,
              width: w,
              height: h,
              originalWidth: origW,
              originalHeight: origH,
              quality: jpegQuality,
              originalSize: file.size || 0,
              compressedSize: compressedBytes
            });
          } catch (err) {
            cleanup();
            reject(err);
          }
        };
        img.src = src;
      }

      if (canUseObjectUrl) {
        try {
          objectUrl = URL.createObjectURL(file);
          processImageSource(objectUrl);
          return;
        } catch (e) {
          cleanup();
        }
      }

      const reader = new FileReader();
      reader.onerror = function () {
        reject(new Error('Không thể đọc tệp ảnh đã chọn.'));
      };
      reader.onload = function () {
        processImageSource(reader.result);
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

  function parseOptionalInt(val) {
    if (val === null || val === undefined || val === '') return null;
    const n = utils.parsePLN(val, false);
    return isNaN(n) ? null : n;
  }

  function sanitizeAmountList(arr, allowZero) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const n = parseOptionalInt(arr[i]);
      if (n !== null && (allowZero ? n >= 0 : n > 0)) {
        out.push(n);
      }
    }
    return out;
  }

  function sumAmounts(arr) {
    let total = 0;
    for (let i = 0; i < arr.length; i++) {
      total += arr[i];
    }
    return total;
  }

  function formatAmountList(arr) {
    return arr
      .map(function (n) {
        return utils.formatPLN(n);
      })
      .join(' + ');
  }

  function buildCalculatedBreakdown(cashItems, cardItems, serviceItems, calculatedRevenue, fallbackNote) {
    const parts = [];
    if (cashItems.length > 0) {
      const cashSum = sumAmounts(cashItems);
      parts.push(
        cashItems.length > 1
          ? 'TM (' + formatAmountList(cashItems) + ' = ' + utils.formatPLN(cashSum) + ')'
          : 'TM: ' + utils.formatPLN(cashSum)
      );
    }
    if (cardItems.length > 0) {
      const cardSum = sumAmounts(cardItems);
      parts.push(
        cardItems.length > 1
          ? 'Thẻ (' + formatAmountList(cardItems) + ' = ' + utils.formatPLN(cardSum) + ')'
          : 'Thẻ: ' + utils.formatPLN(cardSum)
      );
    }
    if (serviceItems.length > 0) {
      parts.push('Khách: ' + formatAmountList(serviceItems));
    }
    if (parts.length > 0) {
      return parts.join(' + ') + ' = ' + utils.formatPLN(calculatedRevenue);
    }
    if (calculatedRevenue !== null) {
      return fallbackNote || 'Tự cộng: ' + utils.formatPLN(calculatedRevenue);
    }
    return '';
  }

  function getRevenueComparison(circledRevenue, calculatedRevenue) {
    const hasCircled = circledRevenue !== null && circledRevenue !== undefined;
    const hasCalculated = calculatedRevenue !== null && calculatedRevenue !== undefined;
    if (hasCircled && hasCalculated) {
      const diff = calculatedRevenue - circledRevenue;
      return {
        status: diff === 0 ? 'match' : 'mismatch',
        diff: diff
      };
    }
    if (hasCircled) {
      return { status: 'circled_only', diff: null };
    }
    if (hasCalculated) {
      return { status: 'calculated_only', diff: null };
    }
    return { status: 'none', diff: null };
  }

  function normalizeScannedItem(it, activeEmps) {
    const matchedEmp = fuzzyMatchEmployee(it.rawNameInImage, it.employeeId, activeEmps);
    const isOff = Boolean(it.isOffDay);

    const circledAmounts = sanitizeAmountList(it.circledAmounts, true);
    let circledRevenue = null;
    if (!isOff) {
      if (circledAmounts.length > 0) {
        circledRevenue = sumAmounts(circledAmounts);
      } else {
        const directCircled = parseOptionalInt(it.circledRevenue);
        if (directCircled !== null) {
          circledRevenue = directCircled;
        } else {
          const legacyRev = parseOptionalInt(it.revenue);
          if (legacyRev !== null) circledRevenue = legacyRev;
        }
      }
    }

    const cashItems = isOff ? [] : sanitizeAmountList(it.cashItems, false);
    const cardItems = isOff ? [] : sanitizeAmountList(it.cardItems, false);
    const serviceItems = isOff ? [] : sanitizeAmountList(it.serviceItems, false);
    const hasDetailItems = cashItems.length > 0 || cardItems.length > 0 || serviceItems.length > 0;

    let calculatedRevenue = null;
    if (!isOff) {
      if (hasDetailItems) {
        calculatedRevenue = sumAmounts(cashItems) + sumAmounts(cardItems) + sumAmounts(serviceItems);
      } else {
        calculatedRevenue = parseOptionalInt(it.calculatedRevenue);
      }
    }

    const calculatedBreakdown = isOff
      ? ''
      : buildCalculatedBreakdown(
          cashItems,
          cardItems,
          serviceItems,
          calculatedRevenue,
          it.breakdownNote ? String(it.breakdownNote).trim() : ''
        );

    const circledBreakdown =
      !isOff && circledAmounts.length > 1
        ? 'Ô khoanh: ' + formatAmountList(circledAmounts) + ' = ' + utils.formatPLN(circledRevenue)
        : '';

    const tipAmounts = sanitizeAmountList(it.tipAmounts, false);
    const tip =
      tipAmounts.length > 0
        ? sumAmounts(tipAmounts)
        : Math.max(0, parseOptionalInt(it.tip) || 0);
    const tipBreakdown =
      tipAmounts.length > 1
        ? 'Ô vuông: ' + formatAmountList(tipAmounts)
        : tipAmounts.length === 1
        ? 'Ô vuông: ' + utils.formatPLN(tipAmounts[0])
        : '';

    let revenueSource = 'circled';
    let revenue = null;
    if (isOff) {
      revenueSource = 'off';
      revenue = null;
    } else if (circledRevenue !== null) {
      revenueSource = 'circled';
      revenue = circledRevenue;
    } else if (calculatedRevenue !== null) {
      revenueSource = 'calculated';
      revenue = calculatedRevenue;
    } else {
      revenueSource = 'circled';
      revenue = 0;
    }

    const comparison = isOff
      ? { status: 'off', diff: null }
      : getRevenueComparison(circledRevenue, calculatedRevenue);

    return {
      checked: true,
      employeeId: matchedEmp ? matchedEmp.id : '',
      rawNameInImage: String(it.rawNameInImage || '').trim(),
      isOffDay: isOff,
      circledAmounts: circledAmounts,
      circledRevenue: circledRevenue,
      circledBreakdown: circledBreakdown,
      cashItems: cashItems,
      cardItems: cardItems,
      serviceItems: serviceItems,
      calculatedRevenue: calculatedRevenue,
      calculatedBreakdown: calculatedBreakdown,
      revenueSource: revenueSource,
      revenue: revenue,
      comparison: comparison,
      tipAmounts: tipAmounts,
      tip: tip,
      tipBreakdown: tipBreakdown,
      advance: Math.max(0, parseOptionalInt(it.advance) || 0),
      note: String(it.note || '').trim()
    };
  }

  async function scanLedgerImage(file, employees, defaultDate, aiConfig) {
    const apiKey = (aiConfig && aiConfig.apiKey ? aiConfig.apiKey : '').trim();
    const model = (aiConfig && aiConfig.model) || 'gemini-2.5-flash';
    if (!apiKey) {
      throw new Error('Chưa cài đặt Gemini API Key. Vui lòng nhập API Key trước khi quét ảnh.');
    }

    const imgData = await fileToResizedBase64(file, DEFAULT_MAX_IMAGE_DIM, DEFAULT_JPEG_QUALITY);
    const activeEmps = employees.filter(function (e) { return !e.isHidden; });
    const empListText = activeEmps
      .map(function (e, idx) {
        return idx + 1 + '. id="' + e.id + '", tên="' + e.name + '"';
      })
      .join('\n');

    const prompt =
      'Bạn là trợ lý kế toán chuyên đọc ảnh chụp sổ tay viết tay ghi doanh thu hàng ngày của tiệm (đơn vị tiền tệ PLN).\n' +
      'Danh sách nhân viên hiện có:\n' +
      empListText +
      '\n\nNgày mặc định đang chọn trên sổ: ' +
      defaultDate +
      '\n\nNHIỆM VỤ CHÍNH — ĐỌC THẬT KỸ CHỮ VIẾT TAY VÀ TÁCH BẠCH 2 NGUỒN DOANH THU CHO TỪNG NHÂN VIÊN:\n' +
      '1. Đọc chính xác tên từng nhân viên trên sổ (cả dạng cột đứng hoặc dạng dòng/khối riêng, ví dụ: Linh, Anna, Sara, Dawid...).\n' +
      '2. Với MỖI nhân viên, tách riêng TUYỆT ĐỐI 3 loại con số sau, KHÔNG BAO GIỜ CỘNG TRÙNG:\n' +
      '   (A) SỐ KHOANH TRÒN (vòng tròn / elip bao quanh số) -> đưa vào "circledAmounts" và "circledRevenue":\n' +
      '       - Đây là con số tổng tiền làm cuối ngày nhân viên tự cộng và khoanh tròn lại (ví dụ: Linh 300, Anna 200, Sara 200, Dawid 200).\n' +
      '       - CHỈ lấy đúng con số nằm trong vòng tròn. KHÔNG cộng thêm các dòng khách lẻ vào "circledRevenue".\n' +
      '       - Nếu nhân viên đó không có số nào khoanh tròn, đặt "circledAmounts": [] và "circledRevenue": null.\n' +
      '   (B) CÁC KHOẢN TIỀN LÀM KHÔNG KHOANH TRÒN -> tách vào "cashItems", "cardItems", "serviceItems" để đối chiếu xem cộng thủ công có đúng với số khoanh tròn không:\n' +
      '       - Nếu nhân viên có tách cột Tiền mặt ("tm", "TM", "tiền mặt", "cash", "gotówka") và cột Thẻ ("thẻ", "the", "card", "karta", "ck"):\n' +
      '         * Đưa từng khoản tiền mặt (KHÔNG khoanh tròn, KHÔNG phải ô vuông tip) vào "cashItems".\n' +
      '         * Đưa từng khoản thẻ (KHÔNG khoanh tròn, KHÔNG phải ô vuông tip) vào "cardItems".\n' +
      '         * LƯU Ý CHỐNG CỘNG TRÙNG: Nếu cột tm hoặc cột thẻ có dòng gạch ngang cộng tổng phụ của cột (subtotal), CHỈ ghi các dòng khách thành phần vào mảng, TUYỆT ĐỐI KHÔNG đưa cả dòng thành phần lẫn tổng phụ vào cùng mảng. Nếu cột chỉ ghi đúng 1 con số tổng cột (không liệt kê từng khách), thì đưa con số đó vào mảng (vd: Dawid có tm + thẻ cộng lại ra 200).\n' +
      '       - Nếu nhân viên chỉ liệt kê các dòng khách lẻ không chia cột tm/thẻ (ví dụ: Anna có 100 và 100; Sara tương tự):\n' +
      '         * Đưa từng khoản khách lẻ không khoanh tròn vào "serviceItems" (ví dụ: [100, 100]).\n' +
      '         * "serviceItems" CHỈ dùng cho các khoản KHÔNG nằm trong "cashItems" và "cardItems" (tránh trùng lặp).\n' +
      '       - TUYỆT ĐỐI KHÔNG đưa số trong vòng tròn ("circledAmounts") hoặc dòng tổng cuối ngày (= tổng) vào "cashItems", "cardItems" hay "serviceItems".\n' +
      '       - TUYỆT ĐỐI KHÔNG đưa tiền tip trong ô vuông vào các mảng doanh thu.\n' +
      '       - "calculatedRevenue" = tổng của cashItems + cardItems + serviceItems. Nếu nhân viên CHỈ ghi 1 con số khoanh tròn mà không có bất kỳ dòng khách lẻ hay cột tm/thẻ nào khác, đặt cashItems=[], cardItems=[], serviceItems=[] và calculatedRevenue=null.\n' +
      '   (C) TIỀN TIP TRONG Ô VUÔNG (khung vuông / chữ nhật bao quanh số, hoặc ghi rõ "tip") -> đưa vào "tipAmounts" và "tip":\n' +
      '       - Tiền tip ô vuông được cộng thẳng 100% cho nhân viên, KHÔNG đưa vào doanh thu.\n' +
      '       - Nếu có nhiều ô vuông cho cùng 1 nhân viên, liệt kê tất cả vào "tipAmounts" và cộng tổng vào "tip".\n\n' +
      'QUY TẮC BỔ SUNG QUAN TRỌNG:\n' +
      '1. Đối chiếu tên nhân viên trong ảnh (kể cả viết tắt, không dấu hoặc hơi lệch chữ) với đúng employeeId trong danh sách trên. Nếu không khớp chắc chắn, đặt employeeId = null và giữ nguyên rawNameInImage.\n' +
      '2. Tất cả số tiền phải là số nguyên PLN (ví dụ: 6.000 -> 6000, 1.250 -> 1250, 100 -> 100). Không dùng số thập phân.\n' +
      '3. Bỏ qua hoàn toàn các số bị gạch xóa, số giờ hẹn (vd 10:30, 14h), số thứ tự hoặc ngày tháng — không nhầm với tiền.\n' +
      '4. Nếu ghi "nghỉ", "off", "vắng", "không làm" thì isOffDay = true, circledRevenue = null, calculatedRevenue = null.\n' +
      '5. Nếu có ghi tạm ứng ("ứng", "tạm ứng", "adv") thì điền vào "advance" (không đưa vào doanh thu). KHÔNG đọc hay xuất mục thưởng/phạt.\n' +
      '6. Nếu thấy ngày tháng rõ ràng trên trang sổ, điền detectedDate theo định dạng YYYY-MM-DD (năm mặc định ' +
      defaultDate.slice(0, 4) +
      '), nếu không thấy thì để null.\n' +
      '7. Trả về DUY NHẤT JSON đúng cấu trúc sau:\n' +
      '{\n' +
      '  "detectedDate": "YYYY-MM-DD hoặc null",\n' +
      '  "summaryNote": "ghi chú tổng quan ngắn gọn về trang sổ (nhân viên, số khoanh tròn, cột tm/thẻ, ô vuông tip)",\n' +
      '  "items": [\n' +
      '    {\n' +
      '      "employeeId": "emp_1 hoặc null",\n' +
      '      "rawNameInImage": "tên đọc được trong ảnh",\n' +
      '      "isOffDay": false,\n' +
      '      "circledAmounts": [200],\n' +
      '      "circledRevenue": 200,\n' +
      '      "cashItems": [100],\n' +
      '      "cardItems": [100],\n' +
      '      "serviceItems": [],\n' +
      '      "calculatedRevenue": 200,\n' +
      '      "tipAmounts": [20],\n' +
      '      "tip": 20,\n' +
      '      "advance": 0,\n' +
      '      "breakdownNote": "TM: 100 + Thẻ: 100 = 200",\n' +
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
          temperature: 0.0,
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
      return normalizeScannedItem(it, activeEmps);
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
    DEFAULT_MAX_IMAGE_DIM: DEFAULT_MAX_IMAGE_DIM,
    DEFAULT_JPEG_QUALITY: DEFAULT_JPEG_QUALITY,
    fileToResizedBase64: fileToResizedBase64,
    fuzzyMatchEmployee: fuzzyMatchEmployee,
    getRevenueComparison: getRevenueComparison,
    normalizeScannedItem: normalizeScannedItem,
    scanLedgerImage: scanLedgerImage,
    testGeminiApiKey: testGeminiApiKey
  };
})(typeof window !== 'undefined' ? window : globalThis);

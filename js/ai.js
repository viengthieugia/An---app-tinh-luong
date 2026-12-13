(function (root) {
  'use strict';

  const App = (root.App = root.App || {});
  const utils = App.utils;

  function normalizeForMatch(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .replace(/[łŁ]/g, 'l')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isHintPlausibleForName(normRaw, empName) {
    if (!normRaw) return true;
    const normEmp = normalizeForMatch(empName);
    if (!normEmp) return false;
    if (normEmp === normRaw) return true;
    const rawCompact = normRaw.replace(/\s/g, '');
    const empCompact = normEmp.replace(/\s/g, '');
    if (empCompact === rawCompact) return true;
    const empTokens = normEmp.split(' ');
    if (empTokens.indexOf(normRaw) !== -1) return true;
    const rawTokens = normRaw.split(' ');
    if (normEmp.length >= 2 && rawTokens.indexOf(normEmp) !== -1) return true;
    if (empTokens.length >= 2) {
      const initials = empTokens.map(function (t) { return t.charAt(0); }).join('');
      if (initials === rawCompact) return true;
    }
    if (rawCompact.length <= 1) return false;
    if (normEmp.indexOf(normRaw) === 0 || normRaw.indexOf(normEmp) === 0) return true;
    if (
      empTokens.some(function (t) {
        return t.length >= 2 && (t.indexOf(normRaw) === 0 || normRaw.indexOf(t) === 0);
      })
    ) {
      return true;
    }
    return false;
  }

  /**
   * Match raw handwritten name against active employees (handles exact, accentless, token, initials)
   */
  function fuzzyMatchEmployee(rawName, employeeIdHint, employees) {
    const normRaw = normalizeForMatch(rawName);
    if (normRaw === 'salon') return null;

    // 1. Exact accentless & case-insensitive match
    if (normRaw) {
      const rawCompactExact = normRaw.replace(/\s/g, '');
      for (let i = 0; i < employees.length; i++) {
        const normEmp = normalizeForMatch(employees[i].name);
        if (normEmp === normRaw || normEmp.replace(/\s/g, '') === rawCompactExact) {
          return employees[i];
        }
      }
    }

    // 2. Validate AI employeeIdHint against active employees and rawName
    if (employeeIdHint) {
      const byId = employees.find(function (e) { return e.id === employeeIdHint; });
      if (byId && isHintPlausibleForName(normRaw, byId.name)) {
        return byId;
      }
    }

    if (!normRaw) return null;
    const rawCompact = normRaw.replace(/\s/g, '');
    const rawTokens = normRaw.split(' ');

    // 3. Token, multi-word initials, or prefix overlap
    for (let i = 0; i < employees.length; i++) {
      const normEmp = normalizeForMatch(employees[i].name);
      const empTokens = normEmp.split(' ');
      if (empTokens.indexOf(normRaw) !== -1) return employees[i];
      if (normEmp.length >= 2 && rawTokens.indexOf(normEmp) !== -1) return employees[i];
      if (empTokens.length >= 2) {
        const initials = empTokens.map(function (t) { return t.charAt(0); }).join('');
        if (initials && initials === rawCompact) return employees[i];
      }
      if (
        rawCompact.length >= 3 &&
        normEmp.length >= 3 &&
        (normEmp.indexOf(normRaw) === 0 || normRaw.indexOf(normEmp) === 0)
      ) {
        return employees[i];
      }
    }

    // 4. Number shortcut ("nv 1", "nhan vien 2", "so 2")
    const numMatch = normRaw.match(/^(?:nv|nhan vien|so)\s*(\d+)$/);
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

  function normalizeScannedItem(it, activeEmps) {
    const matchedEmp = fuzzyMatchEmployee(it.rawNameInImage, it.employeeId, activeEmps);
    const isOff = Boolean(it.isOffDay);

    const circledAmounts = sanitizeAmountList(it.circledAmounts, true);
    let circledRevenue = null;
    if (!isOff) {
      if (circledAmounts.length > 0) {
        circledRevenue = sumAmounts(circledAmounts);
      } else if (Array.isArray(it.circledAmounts) && it.circledAmounts.length === 0) {
        const directCircled = parseOptionalInt(it.circledRevenue);
        if (directCircled !== null && directCircled > 0) {
          circledRevenue = directCircled;
        }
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

    const circledBreakdown =
      !isOff && circledAmounts.length > 1
        ? 'Ô khoanh: ' + formatAmountList(circledAmounts) + ' = ' + utils.formatPLN(circledRevenue)
        : '';

    const tipAmounts = sanitizeAmountList(it.tipAmounts, false);
    const parsedTip = parseOptionalInt(it.tip);
    const tip =
      tipAmounts.length > 0
        ? sumAmounts(tipAmounts)
        : Array.isArray(it.tipAmounts) &&
          it.tipAmounts.length === 0 &&
          (parsedTip === null || parsedTip === 0)
        ? 0
        : Math.max(0, parsedTip || 0);
    const tipBreakdown =
      tipAmounts.length > 1
        ? 'Khung vuông: ' + formatAmountList(tipAmounts)
        : tipAmounts.length === 1
        ? 'Khung vuông: ' + utils.formatPLN(tipAmounts[0])
        : '';

    const revenue = isOff ? null : circledRevenue !== null ? circledRevenue : 0;

    return {
      checked: true,
      employeeId: matchedEmp ? matchedEmp.id : '',
      rawNameInImage: String(it.rawNameInImage || '').trim(),
      isOffDay: isOff,
      circledAmounts: circledAmounts,
      circledRevenue: circledRevenue,
      circledBreakdown: circledBreakdown,
      revenue: revenue,
      tipAmounts: tipAmounts,
      tip: tip,
      tipBreakdown: tipBreakdown,
      advance: Math.max(0, parseOptionalInt(it.advance) || 0),
      note: String(it.note || '').trim()
    };
  }

  function normalizeScannedItems(rawItems, activeEmps) {
    if (!Array.isArray(rawItems)) return [];
    const validEmpIds = new Set(
      (activeEmps || []).map(function (e) { return e.id; })
    );
    const out = [];
    for (let i = 0; i < rawItems.length; i++) {
      const normalized = normalizeScannedItem(rawItems[i], activeEmps);
      // Only keep employees present in the app's active employee list; discard unknown names & "Salon"
      if (!normalized.employeeId || !validEmpIds.has(normalized.employeeId)) {
        continue;
      }
      out.push(normalized);
    }
    return out;
  }

  function normalizeSalonFinanceFromParsed(parsed) {
    const src = parsed && typeof parsed === 'object' ? parsed : {};
    const cashAmounts = sanitizeAmountList(src.salonCashCircledAmounts, false);
    const cardAmounts = sanitizeAmountList(src.salonCardCircledAmounts, false);

    let salonCash = 0;
    if (cashAmounts.length > 0) {
      salonCash = sumAmounts(cashAmounts);
    } else if (Array.isArray(src.salonCashCircledAmounts) && src.salonCashCircledAmounts.length === 0) {
      const directCash = parseOptionalInt(src.salonCash);
      salonCash = directCash !== null && directCash > 0 ? directCash : 0;
    } else {
      const rawCash = parseOptionalInt(
        src.salonCash !== undefined
          ? src.salonCash
          : src.tm !== undefined
          ? src.tm
          : src.cash
      );
      salonCash = rawCash !== null && rawCash > 0 ? rawCash : 0;
    }

    let salonCard = 0;
    if (cardAmounts.length > 0) {
      salonCard = sumAmounts(cardAmounts);
    } else if (Array.isArray(src.salonCardCircledAmounts) && src.salonCardCircledAmounts.length === 0) {
      const directCard = parseOptionalInt(src.salonCard);
      salonCard = directCard !== null && directCard > 0 ? directCard : 0;
    } else {
      const rawCard = parseOptionalInt(
        src.salonCard !== undefined
          ? src.salonCard
          : src.card !== undefined
          ? src.card
          : src.the
      );
      salonCard = rawCard !== null && rawCard > 0 ? rawCard : 0;
    }

    const salonCashBreakdown =
      cashAmounts.length > 1
        ? 'Ô khoanh: ' + formatAmountList(cashAmounts) + ' = ' + utils.formatPLN(salonCash)
        : cashAmounts.length === 1
        ? 'Ô khoanh: ' + utils.formatPLN(cashAmounts[0])
        : salonCash > 0
        ? 'Ô khoanh: ' + utils.formatPLN(salonCash)
        : '';

    const salonCardBreakdown =
      cardAmounts.length > 1
        ? 'Ô khoanh: ' + formatAmountList(cardAmounts) + ' = ' + utils.formatPLN(salonCard)
        : cardAmounts.length === 1
        ? 'Ô khoanh: ' + utils.formatPLN(cardAmounts[0])
        : salonCard > 0
        ? 'Ô khoanh: ' + utils.formatPLN(salonCard)
        : '';

    return {
      salonCashCircledAmounts: cashAmounts,
      salonCardCircledAmounts: cardAmounts,
      salonCash: salonCash,
      salonCard: salonCard,
      salonCashBreakdown: salonCashBreakdown,
      salonCardBreakdown: salonCardBreakdown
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
      'Bạn là trợ lý kế toán chuyên đọc ảnh chụp sổ tay viết tay ghi doanh thu hàng ngày của tiệm salon (đơn vị tiền tệ PLN).\n' +
      'Danh sách nhân viên hiện có:\n' +
      empListText +
      '\n\nNgày mặc định đang chọn trên sổ: ' +
      defaultDate +
      '\n\nNGUYÊN TẮC BẮT BUỘC — CHỈ LẤY CON SỐ CÓ NÉT KHOANH TRÒN / OVAL / GẦN TRÒN HOẶC KHUNG VUÔNG / CHỮ NHẬT. MỌI CON SỐ KHÔNG CÓ NÉT KHOANH/KHUNG ĐỀU PHẢI BỎ QUA:\n' +
      '1. TIỀN NHÂN VIÊN LÀM (cột/vùng của từng nhân viên, ví dụ: Linh, Anna, Sara, Dawid...):\n' +
      '   - CHỈ lấy các con số nằm trong NÉT KHOANH TRÒN / OVAL / ELIP / GẦN TRÒN (kể cả nét khoanh viết tay hơi méo hoặc chưa khép kín hoàn toàn) của từng nhân viên -> đưa vào "circledAmounts" và "circledRevenue".\n' +
      '   - TUYỆT ĐỐI BỎ QUA mọi con số KHÔNG có nét khoanh tròn (như danh sách tiền từng khách lẻ viết thành cột, phép tính nháp, ghi chú, số nằm trong khung vuông/chữ nhật).\n' +
      '   - Ví dụ minh họa: nếu cột Linh có nhiều số lẻ nhưng chỉ số 200 được khoanh tròn thì chỉ lấy 200 (tương tự Anna 300, Sara 100, Dawid 400).\n' +
      '   - Nếu một nhân viên có nhiều số được khoanh tròn, liệt kê tất cả vào "circledAmounts" và cộng tổng vào "circledRevenue".\n' +
      '   - Nếu nhân viên không có số nào khoanh tròn, đặt "circledAmounts": [] và "circledRevenue": 0.\n' +
      '2. TIỀN TIP CỦA NHÂN VIÊN:\n' +
      '   - CHỈ lấy các con số nằm trong KHUNG VUÔNG HOẶC KHUNG CHỮ NHẬT (có cạnh thẳng / 4 góc đóng khung quanh con số, ví dụ [20]) thuộc nhân viên tương ứng -> đưa vào "tipAmounts" và "tip".\n' +
      '   - Tiền tip cộng thẳng 100% cho nhân viên đó, KHÔNG cộng vào doanh thu ("circledAmounts"/"circledRevenue").\n' +
      '   - Phân biệt rõ: nét khoanh tròn/oval = Doanh thu; khung vuông/chữ nhật = Tip. Nếu nhân viên có nhiều khung vuông/chữ nhật thì liệt kê vào "tipAmounts" và cộng tổng vào "tip". Nếu không có -> "tipAmounts": [], "tip": 0.\n' +
      '3. CỘT SALON (đưa vào Dòng 1 TM và Dòng 2 Thẻ trên lịch salon — CHỈ LẤY SỐ ĐƯỢC KHOANH):\n' +
      '   - Tìm cột/vùng "Salon" (hoặc vùng ghi TM / Thẻ của tiệm trong ngày).\n' +
      '   - TIỀN MẶT ("salonCashCircledAmounts" & "salonCash"): CHỈ lấy số TM (TM / tiền mặt / cash / gotówka) có NÉT KHOANH TRÒN / OVAL / GẦN TRÒN / HÌNH KHOANH TƯƠNG TỰ bao quanh ở cột Salon (nét khoanh có thể bao quanh riêng con số hoặc bao quanh cả cụm "TM : 200").\n' +
      '   - TIỀN THẺ ("salonCardCircledAmounts" & "salonCard"): CHỈ lấy số Thẻ (Thẻ / tiền thẻ / card / karta) có NÉT KHOANH TRÒN / OVAL / GẦN TRÒN / HÌNH KHOANH TƯƠNG TỰ bao quanh ở cột Salon (nét khoanh có thể bao quanh riêng con số hoặc bao quanh cả cụm "Thẻ 400").\n' +
      '   - TUYỆT ĐỐI BỎ QUA mọi dòng TM / Thẻ KHÔNG CÓ NÉT KHOANH ở cột Salon. Ví dụ: nếu cột Salon ghi dòng "TM : 400 - 200 mua đồ" KHÔNG khoanh, và bên dưới ghi "TM : 200" ĐƯỢC KHOANH cùng "Thẻ 400" ĐƯỢC KHOANH -> chỉ lấy salonCash = 200 và salonCard = 400, bỏ qua hoàn toàn dòng "TM : 400 - 200 mua đồ".\n' +
      '   - Nếu ngày đó KHÔNG có số TM nào được khoanh ở cột Salon -> đặt "salonCashCircledAmounts": [] và "salonCash": 0.\n' +
      '   - Nếu ngày đó KHÔNG có số Thẻ nào được khoanh ở cột Salon -> đặt "salonCardCircledAmounts": [] và "salonCard": 0.\n' +
      '   - KHÔNG đưa cột "Salon" vào mảng "items" và KHÔNG trộn TM / Thẻ vào doanh thu từng nhân viên.\n\n' +
      'QUY TẮC BỔ SUNG QUAN TRỌNG:\n' +
      '1. CHỈ trích xuất vào "items" những nhân viên CÓ TRONG "Danh sách nhân viên hiện có" ở trên (đối chiếu không phân biệt hoa/thường hoặc dấu cơ bản, kể cả viết tắt rõ ràng của người đó). Nếu trên ảnh có người KHÔNG nằm trong danh sách nhân viên hiện có (người lạ), HÃY BỎ QUA HOÀN TOÀN người đó — không ghép nhầm sang nhân viên khác và không đưa vào "items" (hoặc đặt employeeId = null).\n' +
      '2. Tất cả số tiền phải là số nguyên PLN (ví dụ: 6.000 -> 6000, 1.250 -> 1250, 200 -> 200). Không dùng số thập phân.\n' +
      '3. Bỏ qua hoàn toàn các số bị gạch xóa, số giờ hẹn (vd 10:30, 14h), số thứ tự hoặc ngày tháng — không nhầm với tiền.\n' +
      '4. Nếu nhân viên ghi "nghỉ", "off", "vắng", "không làm" thì isOffDay = true, circledAmounts = [] và circledRevenue = null.\n' +
      '5. Nếu có ghi tạm ứng ("ứng", "tạm ứng", "adv") thì điền vào "advance" (không đưa vào doanh thu). KHÔNG đọc hay xuất mục thưởng/phạt.\n' +
      '6. Nếu thấy ngày tháng rõ ràng trên trang sổ (ví dụ 13/12, 14/12), điền detectedDate theo định dạng YYYY-MM-DD (năm mặc định ' +
      defaultDate.slice(0, 4) +
      '), nếu không thấy thì để null.\n' +
      '7. Trả về DUY NHẤT JSON đúng cấu trúc sau:\n' +
      '{\n' +
      '  "detectedDate": "YYYY-MM-DD hoặc null",\n' +
      '  "salonCashCircledAmounts": [200],\n' +
      '  "salonCash": 200,\n' +
      '  "salonCardCircledAmounts": [400],\n' +
      '  "salonCard": 400,\n' +
      '  "summaryNote": "ghi chú ngắn gọn: các số khoanh tròn của từng NV, khung vuông tip, và TM/Thẻ được khoanh ở cột Salon",\n' +
      '  "items": [\n' +
      '    {\n' +
      '      "employeeId": "emp_1 hoặc null",\n' +
      '      "rawNameInImage": "tên đọc được trong ảnh",\n' +
      '      "isOffDay": false,\n' +
      '      "circledAmounts": [200],\n' +
      '      "circledRevenue": 200,\n' +
      '      "tipAmounts": [20],\n' +
      '      "tip": 20,\n' +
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

    const salonFin = normalizeSalonFinanceFromParsed(parsed);
    const normalizedItems = normalizeScannedItems(parsed.items, activeEmps);

    return {
      previewUrl: imgData.previewUrl,
      detectedDate: detectedDate,
      salonCash: salonFin.salonCash,
      salonCard: salonFin.salonCard,
      salonCashCircledAmounts: salonFin.salonCashCircledAmounts,
      salonCardCircledAmounts: salonFin.salonCardCircledAmounts,
      salonCashBreakdown: salonFin.salonCashBreakdown,
      salonCardBreakdown: salonFin.salonCardBreakdown,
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
    normalizeScannedItem: normalizeScannedItem,
    normalizeScannedItems: normalizeScannedItems,
    normalizeSalonFinanceFromParsed: normalizeSalonFinanceFromParsed,
    scanLedgerImage: scanLedgerImage,
    testGeminiApiKey: testGeminiApiKey
  };
})(typeof window !== 'undefined' ? window : globalThis);

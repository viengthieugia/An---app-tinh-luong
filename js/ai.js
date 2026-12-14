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

  function stripCommonNamePrefixes(normStr) {
    return String(normStr || '')
      .replace(/^(?:\d+\s+|(?:nv|nhan vien|so|chi|anh|em|be|co|chu)\s+)+/g, '')
      .trim();
  }

  function levenshtein(a, b) {
    const m = a.length;
    const n = b.length;
    if (!m) return n;
    if (!n) return m;
    const dp = new Array(n + 1);
    for (let j = 0; j <= n; j++) dp[j] = j;
    for (let i = 1; i <= m; i++) {
      let prev = dp[0];
      dp[0] = i;
      for (let j = 1; j <= n; j++) {
        const tmp = dp[j];
        dp[j] =
          a.charAt(i - 1) === b.charAt(j - 1)
            ? prev
            : 1 + Math.min(prev, dp[j], dp[j - 1]);
        prev = tmp;
      }
    }
    return dp[n];
  }

  function isHintPlausibleForName(normRaw, empName) {
    if (!normRaw) return true;
    const cleanedRaw = stripCommonNamePrefixes(normRaw) || normRaw;
    const normEmp = normalizeForMatch(empName);
    if (!normEmp) return false;
    if (normEmp === normRaw || normEmp === cleanedRaw) return true;
    const rawCompact = cleanedRaw.replace(/\s/g, '');
    const empCompact = normEmp.replace(/\s/g, '');
    if (empCompact === rawCompact) return true;
    const empTokens = normEmp.split(' ');
    if (empTokens.indexOf(cleanedRaw) !== -1) return true;
    const rawTokens = cleanedRaw.split(' ');
    if (normEmp.length >= 2 && rawTokens.indexOf(normEmp) !== -1) return true;
    if (
      empTokens.some(function (et) {
        return et.length >= 2 && rawTokens.indexOf(et) !== -1;
      })
    ) {
      return true;
    }
    if (empTokens.length >= 2) {
      const initials = empTokens.map(function (t) { return t.charAt(0); }).join('');
      if (initials === rawCompact) return true;
    }
    if (rawCompact.length <= 1) return false;
    if (normEmp.indexOf(cleanedRaw) === 0 || cleanedRaw.indexOf(normEmp) === 0) return true;
    if (
      empTokens.some(function (t) {
        return t.length >= 2 && (t.indexOf(cleanedRaw) === 0 || cleanedRaw.indexOf(t) === 0);
      })
    ) {
      return true;
    }
    if (rawCompact.length >= 2 && empCompact.length >= 2 && levenshtein(rawCompact, empCompact) <= 1) {
      return true;
    }
    return false;
  }

  /**
   * Match raw handwritten name against active employees (handles exact, accentless, token, initials, minor OCR typos)
   */
  function fuzzyMatchEmployee(rawName, employeeIdHint, employees) {
    const normRawFull = normalizeForMatch(rawName);
    const normRaw = stripCommonNamePrefixes(normRawFull) || normRawFull;
    if (normRaw === 'salon' || normRawFull === 'salon') return null;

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
      if (byId && isHintPlausibleForName(normRawFull, byId.name)) {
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

    // 4. Unique token overlap (e.g., "Chi Linh" -> "My Linh")
    const tokenMatches = [];
    for (let i = 0; i < employees.length; i++) {
      const empTokens = normalizeForMatch(employees[i].name).split(' ');
      const hasShared = empTokens.some(function (et) {
        return et.length >= 2 && rawTokens.indexOf(et) !== -1;
      });
      if (hasShared) tokenMatches.push(employees[i]);
    }
    if (tokenMatches.length === 1) return tokenMatches[0];

    // 5. Unique 1-char OCR typo tolerance (e.g., "Linhh" -> "Linh", "Vi" -> "Vy")
    if (rawCompact.length >= 2) {
      const fuzzyMatches = [];
      for (let i = 0; i < employees.length; i++) {
        const normEmp = normalizeForMatch(employees[i].name);
        const empCompact = normEmp.replace(/\s/g, '');
        const empTokens = normEmp.split(' ');
        if (levenshtein(rawCompact, empCompact) <= 1) {
          fuzzyMatches.push(employees[i]);
          continue;
        }
        if (
          rawCompact.length >= 3 &&
          empTokens.some(function (et) {
            return et.length >= 3 && levenshtein(rawCompact, et) <= 1;
          })
        ) {
          fuzzyMatches.push(employees[i]);
        }
      }
      if (fuzzyMatches.length === 1) return fuzzyMatches[0];
    }

    // 6. Number shortcut ("nv 1", "nhan vien 2", "so 2")
    const numMatch = normRawFull.match(/^(?:nv|nhan vien|so)\s*(\d+)$/);
    if (numMatch) {
      const idx = parseInt(numMatch[1], 10) - 1;
      if (idx >= 0 && idx < employees.length) return employees[idx];
    }
    return null;
  }

  const DEFAULT_MAX_IMAGE_DIM = 1600;
  const DEFAULT_JPEG_QUALITY = 0.85;

  /**
   * Read JPEG EXIF Orientation tag (1..8). Returns 1 if unavailable or non-JPEG.
   */
  async function readExifOrientation(file) {
    if (!file || typeof file.slice !== 'function') return 1;
    try {
      const slice = file.slice(0, 131072);
      if (!slice || typeof slice.arrayBuffer !== 'function') return 1;
      const buf = await slice.arrayBuffer();
      const view = new DataView(buf);
      if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) return 1;

      let offset = 2;
      const len = view.byteLength;
      while (offset + 4 <= len) {
        const marker = view.getUint16(offset, false);
        offset += 2;
        if (marker === 0xffe1) {
          if (offset + 8 > len) return 1;
          // Check "Exif\0\0"
          if (view.getUint32(offset + 2, false) !== 0x45786966 || view.getUint16(offset + 6, false) !== 0x0000) {
            offset += view.getUint16(offset, false);
            continue;
          }
          const tiffStart = offset + 8;
          if (tiffStart + 8 > len) return 1;
          const byteOrder = view.getUint16(tiffStart, false);
          const little = byteOrder === 0x4949;
          if (!little && byteOrder !== 0x4d4d) return 1;
          const ifdOffset = view.getUint32(tiffStart + 4, little);
          const dirStart = tiffStart + ifdOffset;
          if (dirStart + 2 > len) return 1;
          const entries = view.getUint16(dirStart, little);
          for (let i = 0; i < entries; i++) {
            const entryOff = dirStart + 2 + i * 12;
            if (entryOff + 12 > len) break;
            if (view.getUint16(entryOff, little) === 0x0112) {
              const val = view.getUint16(entryOff + 8, little);
              return val >= 1 && val <= 8 ? val : 1;
            }
          }
          return 1;
        }
        if ((marker & 0xff00) !== 0xff00) break;
        if (marker === 0xffda || marker === 0xffd9) break;
        const segLen = view.getUint16(offset, false);
        if (segLen < 2) break;
        offset += segLen;
      }
    } catch (e) {
      // Ignore EXIF parse errors and fall back to orientation 1
    }
    return 1;
  }

  function drawOrientedSourceToCanvas(source, origW, origH, orientation, limit, jpegQuality) {
    const swapDims = orientation >= 5 && orientation <= 8;
    const orientedOrigW = swapDims ? origH : origW;
    const orientedOrigH = swapDims ? origW : origH;

    let outW = orientedOrigW;
    let outH = orientedOrigH;
    if (outW > limit || outH > limit) {
      if (outW >= outH) {
        outH = Math.max(1, Math.round((outH * limit) / outW));
        outW = limit;
      } else {
        outW = Math.max(1, Math.round((outW * limit) / outH));
        outH = limit;
      }
    }

    const drawW = swapDims ? outH : outW;
    const drawH = swapDims ? outW : outH;

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ HTML5 Canvas 2D.');
    }

    // White backdrop ensures transparent PNG/WebP areas stay legible in JPEG output.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);

    ctx.save();
    switch (orientation) {
      case 2:
        ctx.translate(outW, 0);
        ctx.scale(-1, 1);
        break;
      case 3:
        ctx.translate(outW, outH);
        ctx.rotate(Math.PI);
        break;
      case 4:
        ctx.translate(0, outH);
        ctx.scale(1, -1);
        break;
      case 5:
        ctx.rotate(0.5 * Math.PI);
        ctx.scale(1, -1);
        break;
      case 6:
        ctx.rotate(0.5 * Math.PI);
        ctx.translate(0, -outW);
        break;
      case 7:
        ctx.rotate(0.5 * Math.PI);
        ctx.translate(outH, -outW);
        ctx.scale(-1, 1);
        break;
      case 8:
        ctx.rotate(-0.5 * Math.PI);
        ctx.translate(-outH, 0);
        break;
      default:
        break;
    }
    ctx.drawImage(source, 0, 0, drawW, drawH);
    ctx.restore();

    const outDataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
    const base64 = outDataUrl.split(',')[1] || '';
    const compressedBytes = Math.round((base64.length * 3) / 4);
    return {
      base64: base64,
      mimeType: 'image/jpeg',
      previewUrl: outDataUrl,
      width: outW,
      height: outH,
      originalWidth: orientedOrigW,
      originalHeight: orientedOrigH,
      exifOrientation: orientation,
      quality: jpegQuality,
      compressedSize: compressedBytes
    };
  }

  async function fileToResizedBase64(file, maxDim, quality) {
    const limit = typeof maxDim === 'number' && maxDim > 0 ? maxDim : DEFAULT_MAX_IMAGE_DIM;
    const jpegQuality =
      typeof quality === 'number' && quality > 0 && quality <= 1 ? quality : DEFAULT_JPEG_QUALITY;

    if (!file) {
      throw new Error('Không tìm thấy tệp ảnh đầu vào.');
    }

    const exifOrientation = await readExifOrientation(file);

    // Prefer createImageBitmap with imageOrientation:'none' + explicit EXIF transform to avoid double-rotation
    if (typeof createImageBitmap === 'function') {
      let bitmap = null;
      try {
        bitmap = await createImageBitmap(file, { imageOrientation: 'none' });
        const result = drawOrientedSourceToCanvas(
          bitmap,
          bitmap.width,
          bitmap.height,
          exifOrientation,
          limit,
          jpegQuality
        );
        result.originalSize = file.size || 0;
        return result;
      } catch (e) {
        // Fallback to HTMLImageElement below if browser rejects imageOrientation option
      } finally {
        if (bitmap && typeof bitmap.close === 'function') {
          try {
            bitmap.close();
          } catch (e) {
            // ignore close error
          }
        }
      }
    }

    return new Promise(function (resolve, reject) {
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
            // Modern browsers auto-orient <img> via CSS image-orientation: from-image; pass 1 to avoid double-rotation
            const result = drawOrientedSourceToCanvas(img, origW, origH, 1, limit, jpegQuality);
            result.exifOrientation = exifOrientation;
            result.originalSize = file.size || 0;
            cleanup();
            resolve(result);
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
    const src = it && typeof it === 'object' ? it : {};
    const matchedEmp = fuzzyMatchEmployee(src.rawNameInImage, src.employeeId, activeEmps || []);
    const isOff = Boolean(src.isOffDay);

    const circledAmounts = sanitizeAmountList(src.circledAmounts, true);
    let circledRevenue = null;
    let usedFallbackRevenue = false;
    if (!isOff) {
      if (circledAmounts.length > 0) {
        circledRevenue = sumAmounts(circledAmounts);
      } else {
        const directCircled = parseOptionalInt(src.circledRevenue);
        const legacyRev = parseOptionalInt(src.revenue);
        if (directCircled !== null && directCircled > 0) {
          circledRevenue = directCircled;
        } else if (legacyRev !== null && legacyRev > 0) {
          circledRevenue = legacyRev;
          usedFallbackRevenue = true;
        } else if (directCircled === 0 && !Array.isArray(src.circledAmounts)) {
          circledRevenue = 0;
        }
      }
    }

    const circledBreakdown =
      !isOff && circledAmounts.length > 1
        ? 'Ô khoanh: ' + formatAmountList(circledAmounts) + ' = ' + utils.formatPLN(circledRevenue)
        : !isOff && usedFallbackRevenue
        ? 'Doanh thu đọc được: ' + utils.formatPLN(circledRevenue)
        : '';

    const tipAmounts = sanitizeAmountList(src.tipAmounts, false);
    const parsedTip = parseOptionalInt(src.tip);
    const tip =
      tipAmounts.length > 0
        ? sumAmounts(tipAmounts)
        : Math.max(0, parsedTip || 0);
    const tipBreakdown =
      tipAmounts.length > 1
        ? 'Khung vuông: ' + formatAmountList(tipAmounts)
        : tipAmounts.length === 1
        ? 'Khung vuông: ' + utils.formatPLN(tipAmounts[0])
        : tip > 0
        ? 'Tip đọc được: ' + utils.formatPLN(tip)
        : '';

    const revenue = isOff ? null : circledRevenue !== null ? circledRevenue : 0;
    const empId = matchedEmp ? matchedEmp.id : '';

    return {
      checked: Boolean(empId),
      employeeId: empId,
      rawNameInImage: String(src.rawNameInImage || '').trim(),
      isOffDay: isOff,
      circledAmounts: circledAmounts,
      circledRevenue: circledRevenue,
      circledBreakdown: circledBreakdown,
      revenue: revenue,
      tipAmounts: tipAmounts,
      tip: tip,
      tipBreakdown: tipBreakdown,
      advance: Math.max(0, parseOptionalInt(src.advance) || 0),
      note: String(src.note || '').trim()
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
      const normRaw = normalizeForMatch(normalized.rawNameInImage);
      // Discard "Salon" rows or completely empty unrecognized rows
      if (normRaw === 'salon') continue;
      if (!normalized.employeeId || !validEmpIds.has(normalized.employeeId)) {
        const hasAnyValue =
          normalized.isOffDay ||
          (normalized.revenue || 0) > 0 ||
          (normalized.tip || 0) > 0 ||
          (normalized.advance || 0) > 0;
        if (!normalized.rawNameInImage || !hasAnyValue) continue;
        normalized.employeeId = '';
        normalized.checked = false;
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

  function mergeItemsByEmployee(existingItems, incomingItems) {
    const merged = existingItems.slice();
    for (let i = 0; i < incomingItems.length; i++) {
      const inc = incomingItems[i];
      if (!inc.employeeId) {
        merged.push(inc);
        continue;
      }
      const prevIdx = merged.findIndex(function (x) { return x.employeeId === inc.employeeId; });
      if (prevIdx === -1) {
        merged.push(inc);
      } else {
        const prev = merged[prevIdx];
        const prevRev = prev.isOffDay ? 0 : prev.revenue || 0;
        const incRev = inc.isOffDay ? 0 : inc.revenue || 0;
        const combinedRev = prevRev + incRev;
        const combinedTip = (prev.tip || 0) + (inc.tip || 0);
        const combinedAdv = (prev.advance || 0) + (inc.advance || 0);
        const combinedCircles = (prev.circledAmounts || []).concat(inc.circledAmounts || []);
        const combinedTips = (prev.tipAmounts || []).concat(inc.tipAmounts || []);
        merged[prevIdx] = {
          checked: prev.checked || inc.checked,
          employeeId: prev.employeeId,
          rawNameInImage:
            prev.rawNameInImage === inc.rawNameInImage
              ? prev.rawNameInImage
              : [prev.rawNameInImage, inc.rawNameInImage].filter(Boolean).join(' / '),
          isOffDay: prev.isOffDay && inc.isOffDay,
          circledAmounts: combinedCircles,
          circledRevenue: prev.isOffDay && inc.isOffDay ? null : combinedRev,
          circledBreakdown:
            combinedCircles.length > 1
              ? 'Ô khoanh: ' + formatAmountList(combinedCircles) + ' = ' + utils.formatPLN(combinedRev)
              : prev.circledBreakdown || inc.circledBreakdown,
          revenue: prev.isOffDay && inc.isOffDay ? null : combinedRev,
          tipAmounts: combinedTips,
          tip: combinedTip,
          tipBreakdown:
            combinedTips.length > 1
              ? 'Khung vuông: ' + formatAmountList(combinedTips)
              : prev.tipBreakdown || inc.tipBreakdown,
          advance: combinedAdv,
          note: [prev.note, inc.note].filter(Boolean).join('; ')
        };
      }
    }
    return merged;
  }

  function normalizeScannedDay(rawDay, activeEmps, fallbackDate) {
    const src = rawDay && typeof rawDay === 'object' ? rawDay : {};
    const detectedDate =
      src.detectedDate && utils.parseISODate(src.detectedDate)
        ? src.detectedDate
        : fallbackDate;
    const salonFin = normalizeSalonFinanceFromParsed(src);
    const items = normalizeScannedItems(src.items, activeEmps);

    return {
      detectedDate: detectedDate,
      rawDateText: String(src.rawDateText || '').trim(),
      salonCash: salonFin.salonCash,
      salonCard: salonFin.salonCard,
      salonCashCircledAmounts: salonFin.salonCashCircledAmounts,
      salonCardCircledAmounts: salonFin.salonCardCircledAmounts,
      salonCashBreakdown: salonFin.salonCashBreakdown,
      salonCardBreakdown: salonFin.salonCardBreakdown,
      summaryNote: String(src.summaryNote || '').trim(),
      items: items
    };
  }

  function normalizeScanResult(parsed, activeEmps, defaultDate, imgData) {
    const src = parsed && typeof parsed === 'object' ? parsed : {};
    const rawDays =
      Array.isArray(src.days) && src.days.length > 0
        ? src.days
        : [src];

    const normalizedList = rawDays.map(function (d) {
      return normalizeScannedDay(d, activeEmps, defaultDate);
    });

    // Merge blocks that resolved to the exact same ISO date so saving never overwrites earlier blocks
    const byDate = new Map();
    for (let i = 0; i < normalizedList.length; i++) {
      const dayObj = normalizedList[i];
      const key = dayObj.detectedDate || defaultDate;
      if (!byDate.has(key)) {
        byDate.set(key, dayObj);
      } else {
        const prev = byDate.get(key);
        const cashList = prev.salonCashCircledAmounts.concat(dayObj.salonCashCircledAmounts);
        const cardList = prev.salonCardCircledAmounts.concat(dayObj.salonCardCircledAmounts);
        const totalCash = prev.salonCash + dayObj.salonCash;
        const totalCard = prev.salonCard + dayObj.salonCard;
        byDate.set(key, {
          detectedDate: key,
          rawDateText: prev.rawDateText || dayObj.rawDateText,
          salonCash: totalCash,
          salonCard: totalCard,
          salonCashCircledAmounts: cashList,
          salonCardCircledAmounts: cardList,
          salonCashBreakdown:
            cashList.length > 1
              ? 'Ô khoanh: ' + formatAmountList(cashList) + ' = ' + utils.formatPLN(totalCash)
              : prev.salonCashBreakdown || dayObj.salonCashBreakdown,
          salonCardBreakdown:
            cardList.length > 1
              ? 'Ô khoanh: ' + formatAmountList(cardList) + ' = ' + utils.formatPLN(totalCard)
              : prev.salonCardBreakdown || dayObj.salonCardBreakdown,
          summaryNote: [prev.summaryNote, dayObj.summaryNote].filter(Boolean).join(' · '),
          items: mergeItemsByEmployee(prev.items, dayObj.items)
        });
      }
    }

    const days = Array.from(byDate.values()).sort(function (a, b) {
      return String(a.detectedDate || '').localeCompare(String(b.detectedDate || ''));
    });
    const first = days[0];

    return {
      previewUrl: imgData ? imgData.previewUrl : '',
      exifOrientation: imgData ? imgData.exifOrientation || 1 : 1,
      summaryNote: String(src.summaryNote || '').trim() || (first ? first.summaryNote : ''),
      days: days,
      // Top-level compatibility fields from first day
      detectedDate: first ? first.detectedDate : defaultDate,
      salonCash: first ? first.salonCash : 0,
      salonCard: first ? first.salonCard : 0,
      salonCashCircledAmounts: first ? first.salonCashCircledAmounts : [],
      salonCardCircledAmounts: first ? first.salonCardCircledAmounts : [],
      salonCashBreakdown: first ? first.salonCashBreakdown : '',
      salonCardBreakdown: first ? first.salonCardBreakdown : '',
      items: first ? first.items : []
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
      '\n\nXỬ LÝ HƯỚNG ẢNH & NHIỀU NGÀY (BẮT BUỘC):\n' +
      '- ẢNH CÓ THỂ BỊ XOAY 90°, 180°, 270°, NẰM NGANG, NGƯỢC ĐẦU HOẶC NGHIÊNG. Hãy tự nhận diện chiều chữ viết tay để đọc đúng hướng thẳng đứng từ trên xuống dưới, trái sang phải — tuyệt đối không bỏ sót cột/dòng hay ghép nhầm số giữa các nhân viên.\n' +
      '- TRÊN CÙNG MỘT ẢNH SỔ CÓ THỂ CÓ NHIỀU NGÀY KHÁC NHAU (ví dụ nửa trên/trái là khối ngày 13/12, nửa dưới/phải là khối ngày 14/12, hoặc 2 trang sổ chụp chung). Phải quét TOÀN BỘ ảnh và tách riêng TỪNG NGÀY vào mảng "days". Mỗi ngày giữ riêng "detectedDate", "salonCash", "salonCard" và "items" nhân viên của đúng ngày đó — tuyệt đối không bỏ sót ngày nào và không gộp dữ liệu ngày này sang ngày khác.\n' +
      '\nNGUYÊN TẮC ĐỌC SỐ CHO TỪNG NGÀY:\n' +
      '1. DOANH THU NHÂN VIÊN (cột/dòng của từng nhân viên, ví dụ: Linh, Anna, Sara, Dawid...):\n' +
      '   - Ưu tiên tuyệt đối lấy các con số nằm trong NÉT KHOANH TRÒN / OVAL / ELIP / GẦN TRÒN (kể cả nét khoanh viết tay hơi méo hoặc chưa khép kín hoàn toàn) của từng nhân viên -> đưa vào "circledAmounts" và "circledRevenue".\n' +
      '   - BỎ QUA danh sách tiền từng khách lẻ viết thành cột, phép tính nháp, ghi chú, số nằm trong khung vuông/chữ nhật.\n' +
      '   - Nếu một nhân viên có nhiều số được khoanh tròn trong cùng ngày, liệt kê tất cả vào "circledAmounts" và cộng tổng vào "circledRevenue".\n' +
      '   - Nếu nhân viên chỉ ghi 1 số tổng doanh thu rõ ràng ở cột/dòng của họ (không phải danh sách khách lẻ) mà nét khoanh mờ hoặc không khoanh, vẫn ghi nhận số tổng đó vào "circledRevenue" (và "circledAmounts": []). Nếu thực sự không có doanh thu -> "circledAmounts": [], "circledRevenue": 0.\n' +
      '2. TIỀN TIP CỦA NHÂN VIÊN:\n' +
      '   - Lấy các con số nằm trong KHUNG VUÔNG HOẶC KHUNG CHỮ NHẬT (có cạnh thẳng / 4 góc đóng khung quanh con số, ví dụ [20]) HOẶC số ghi tách riêng kèm chú thích tip ("tip", "bo", "T:", "t:") thuộc nhân viên tương ứng -> đưa vào "tipAmounts" và "tip".\n' +
      '   - Tiền tip cộng thẳng 100% cho nhân viên đó, KHÔNG cộng vào doanh thu ("circledAmounts"/"circledRevenue").\n' +
      '   - Phân biệt rõ: nét khoanh tròn/oval = Doanh thu; khung vuông/chữ nhật hoặc số chú thích tip = Tip. Nếu có nhiều số tip thì liệt kê vào "tipAmounts" và cộng tổng vào "tip". Nếu không có -> "tipAmounts": [], "tip": 0.\n' +
      '3. CỘT SALON CỦA TỪNG NGÀY (đưa vào Dòng 1 TM và Dòng 2 Thẻ trên lịch salon — CHỈ LẤY SỐ ĐƯỢC KHOANH):\n' +
      '   - Tìm cột/vùng "Salon" (hoặc vùng ghi TM / Thẻ của tiệm trong đúng ngày đó).\n' +
      '   - TIỀN MẶT ("salonCashCircledAmounts" & "salonCash"): CHỈ lấy số TM (TM / tiền mặt / cash / gotówka) có NÉT KHOANH TRÒN / OVAL / GẦN TRÒN / HÌNH KHOANH TƯƠNG TỰ bao quanh ở cột Salon.\n' +
      '   - TIỀN THẺ ("salonCardCircledAmounts" & "salonCard"): CHỈ lấy số Thẻ (Thẻ / tiền thẻ / card / karta) có NÉT KHOANH TRÒN / OVAL / GẦN TRÒN / HÌNH KHOANH TƯƠNG TỰ bao quanh ở cột Salon.\n' +
      '   - TUYỆT ĐỐI BỎ QUA mọi dòng TM / Thẻ KHÔNG CÓ NÉT KHOANH ở cột Salon (ví dụ dòng "TM : 400 - 200 mua đồ" không khoanh thì bỏ qua, chỉ lấy dòng có khoanh).\n' +
      '   - Nếu ngày đó KHÔNG có số TM hoặc Thẻ nào được khoanh ở cột Salon -> đặt mảng rỗng [] và giá trị 0.\n' +
      '   - KHÔNG đưa cột "Salon" vào mảng "items" và KHÔNG bỏ trống mảng "items" nếu trên ngày đó có ghi tên và số của nhân viên.\n\n' +
      'QUY TẮC BỔ SUNG QUAN TRỌNG:\n' +
      '1. Đối chiếu tên nhân viên với "Danh sách nhân viên hiện có" (không phân biệt hoa/thường hoặc dấu cơ bản, kể cả viết tắt rõ ràng) và điền "employeeId" tương ứng. Nếu trên ảnh có tên nhân viên mà không khớp ai trong danh sách thì vẫn giữ "rawNameInImage" và đặt "employeeId": null.\n' +
      '2. Tất cả số tiền phải là số nguyên PLN (ví dụ: 6.000 -> 6000, 1.250 -> 1250, 200 -> 200). Không dùng số thập phân.\n' +
      '3. Bỏ qua hoàn toàn các số bị gạch xóa, số giờ hẹn (vd 10:30, 14h), số thứ tự hoặc ngày tháng — không nhầm với tiền.\n' +
      '4. Nếu nhân viên ghi "nghỉ", "off", "vắng", "không làm" thì isOffDay = true, circledAmounts = [] và circledRevenue = null.\n' +
      '5. Nếu có ghi tạm ứng ("ứng", "tạm ứng", "adv") thì điền vào "advance" (không đưa vào doanh thu). KHÔNG đọc hay xuất mục thưởng/phạt.\n' +
      '6. Với mỗi ngày tìm thấy trên ảnh (ví dụ 13/12, 14/12), điền "detectedDate" theo định dạng YYYY-MM-DD (năm mặc định ' +
      defaultDate.slice(0, 4) +
      ') và "rawDateText" là chữ ngày đọc được (vd "13/12"). Nếu không thấy ngày thì để null.\n' +
      '7. Trả về DUY NHẤT JSON đúng cấu trúc sau:\n' +
      '{\n' +
      '  "summaryNote": "tóm tắt các ngày đã nhận diện trên ảnh",\n' +
      '  "days": [\n' +
      '    {\n' +
      '      "detectedDate": "YYYY-MM-DD hoặc null",\n' +
      '      "rawDateText": "13/12",\n' +
      '      "salonCashCircledAmounts": [200],\n' +
      '      "salonCash": 200,\n' +
      '      "salonCardCircledAmounts": [400],\n' +
      '      "salonCard": 400,\n' +
      '      "summaryNote": "ghi chú ngắn gọn cho ngày này",\n' +
      '      "items": [\n' +
      '        {\n' +
      '          "employeeId": "emp_1 hoặc null",\n' +
      '          "rawNameInImage": "tên đọc được trong ảnh",\n' +
      '          "isOffDay": false,\n' +
      '          "circledAmounts": [200],\n' +
      '          "circledRevenue": 200,\n' +
      '          "tipAmounts": [20],\n' +
      '          "tip": 20,\n' +
      '          "advance": 0,\n' +
      '          "note": ""\n' +
      '        }\n' +
      '      ]\n' +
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
    return normalizeScanResult(parsed, activeEmps, defaultDate, imgData);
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
    readExifOrientation: readExifOrientation,
    fileToResizedBase64: fileToResizedBase64,
    fuzzyMatchEmployee: fuzzyMatchEmployee,
    normalizeScannedItem: normalizeScannedItem,
    normalizeScannedItems: normalizeScannedItems,
    normalizeSalonFinanceFromParsed: normalizeSalonFinanceFromParsed,
    normalizeScannedDay: normalizeScannedDay,
    normalizeScanResult: normalizeScanResult,
    scanLedgerImage: scanLedgerImage,
    testGeminiApiKey: testGeminiApiKey
  };
})(typeof window !== 'undefined' ? window : globalThis);

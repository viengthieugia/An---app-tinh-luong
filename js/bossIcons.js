(function (root) {
  'use strict';

  const App = (root.App = root.App || {});

  /**
   * Registry of 20 animated Chibi Boss icons (10 female, 10 male)
   * modeled closely after the user's 2 reference sticker sheets.
   * All icons face RIGHT (viewBox 0 0 64 52) with expressive anime eyes,
   * thick eyebrows, anger marks, shouting mouth, sweat drops, and animated props.
   */

  function buildPropSVG(propType) {
    switch (propType) {
      case 'bamboo':
        return (
          '<path d="M40 31C44 24 47.5 16 50.5 7.5" stroke="#a16207" stroke-width="2.6" stroke-linecap="round" fill="none"/>' +
          '<path d="M40.3 30.4C44.2 23.6 47.5 15.8 50.3 7.8" stroke="#fde047" stroke-width="0.9" stroke-linecap="round" opacity="0.6" fill="none"/>' +
          '<path d="M43.2 22.8L45.2 23.7M46.5 15.6L48.5 16.5" stroke="#78350f" stroke-width="1"/>'
        );
      case 'whisk':
        return (
          '<path d="M40 31.5L46 18.5" stroke="#78350f" stroke-width="2.2" stroke-linecap="round"/>' +
          '<path d="M46 18.5L48.5 7.5M46 18.5L51.5 9M46 18.5L53.5 12" stroke="#92400e" stroke-width="1.2" stroke-linecap="round"/>'
        );
      case 'point':
        return (
          '<path d="M40.5 28L48 27.5" stroke="#fed7aa" stroke-width="3" stroke-linecap="round"/>' +
          '<path d="M40.5 28L48 27.5" stroke="#1e293b" stroke-width="1.1" stroke-linecap="round"/>'
        );
      case 'rolling_pin':
        return (
          '<path d="M40.5 30.5L49 12" stroke="#92400e" stroke-width="1.8" stroke-linecap="round"/>' +
          '<rect x="42.5" y="13.5" width="4.4" height="12.5" rx="1.6" transform="rotate(26 44.7 19.7)" fill="#d97706" stroke="#78350f" stroke-width="1.1"/>'
        );
      case 'megaphone_red':
        return (
          '<path d="M39.5 26.5L47 21.5V30.5L39.5 28Z" fill="#dc2626" stroke="#1e293b" stroke-width="1.1" stroke-linejoin="round"/>' +
          '<ellipse cx="47.5" cy="26" rx="1.8" ry="4.5" fill="#fca5a5" stroke="#1e293b" stroke-width="1"/>' +
          '<path d="M51 22.5L54 21M51.5 26H55M51 29.5L54 31" stroke="#1e293b" stroke-width="1.2" stroke-linecap="round"/>'
        );
      case 'megaphone_silver':
        return (
          '<path d="M39.5 26.5L47 21.5V30.5L39.5 28Z" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.1" stroke-linejoin="round"/>' +
          '<ellipse cx="47.5" cy="26" rx="1.8" ry="4.5" fill="#ef4444" stroke="#1e293b" stroke-width="1"/>' +
          '<path d="M51 22.5L54 21M51.5 26H55M51 29.5L54 31" stroke="#1e293b" stroke-width="1.2" stroke-linecap="round"/>'
        );
      case 'pointer':
        return '<path d="M40 30L51.5 14" stroke="#92400e" stroke-width="1.8" stroke-linecap="round"/>';
      case 'shoulder_bamboo':
        return (
          '<path d="M12 31.5L47 16.5" stroke="#a16207" stroke-width="2.5" stroke-linecap="round"/>' +
          '<path d="M40 28L48 27.5" stroke="#fed7aa" stroke-width="2.6" stroke-linecap="round"/>'
        );
      default:
        return buildPropSVG('bamboo');
    }
  }

  function buildBackPropSVG(b) {
    if (b.backProp === 'duster') {
      return (
        '<path d="M13 33L7.5 41" stroke="#78350f" stroke-width="1.8" stroke-linecap="round"/>' +
        '<ellipse cx="6.8" cy="41.5" rx="3.2" ry="2.2" transform="rotate(-35 6.8 41.5)" fill="#d6b892" stroke="#78350f" stroke-width="1"/>'
      );
    }
    if (b.backProp === 'hook_cane') {
      return (
        '<path d="M13.5 30L9.5 12" stroke="#92400e" stroke-width="2.2" stroke-linecap="round"/>' +
        '<path d="M9.5 12C9 9.2 12.2 8.8 12.5 11.2" stroke="#92400e" stroke-width="2" stroke-linecap="round" fill="none"/>'
      );
    }
    if (b.backProp === 'clipboard') {
      return (
        '<rect x="9" y="29" width="7.5" height="9.5" rx="1.2" transform="rotate(-12 12 33)" fill="#f8fafc" stroke="#1e293b" stroke-width="1.1"/>' +
        '<rect x="11" y="28.2" width="3.2" height="1.5" rx="0.4" transform="rotate(-12 12 29)" fill="#64748b"/>'
      );
    }
    if (b.backProp === 'bamboo_left') {
      return '<path d="M12.5 29L7.5 11.5" stroke="#a16207" stroke-width="2.4" stroke-linecap="round"/>';
    }
    if (b.backProp === 'bamboo_waist') {
      return '<path d="M10 34L35 42" stroke="#a16207" stroke-width="2.3" stroke-linecap="round"/>';
    }
    return '';
  }

  function buildHairBackSVG(b) {
    switch (b.hairStyle) {
      case 'low_bun':
        return '<circle cx="13.5" cy="20.5" r="4" fill="' + b.hairColor + '" stroke="#1e293b" stroke-width="1.2"/>';
      case 'high_bun':
        return '<circle cx="17.5" cy="6.2" r="4.8" fill="' + b.hairColor + '" stroke="#1e293b" stroke-width="1.2"/>';
      case 'ponytail':
        return '<path d="M15.5 11C9 10.5 6.5 16 8 23.5C11 22 13.5 19.5 15 16Z" fill="' + b.hairColor + '" stroke="#1e293b" stroke-width="1.2" stroke-linejoin="round"/>';
      case 'braid':
        return (
          '<path d="M17.5 19C16 23.5 15 27.5 16 30.5C17.8 29.5 19 25.5 19.5 20Z" fill="' + b.hairColor + '" stroke="#1e293b" stroke-width="1.1"/>' +
          '<circle cx="15.8" cy="29.5" r="1.2" fill="#ef4444"/>'
        );
      case 'curly_puff':
        return (
          '<circle cx="14.5" cy="11.5" r="4.8" fill="' + b.hairColor + '" stroke="#1e293b" stroke-width="1.2"/>' +
          '<circle cx="13.5" cy="17.5" r="4.4" fill="' + b.hairColor + '" stroke="#1e293b" stroke-width="1.2"/>' +
          '<circle cx="19.5" cy="7.2" r="4.5" fill="' + b.hairColor + '" stroke="#1e293b" stroke-width="1.2"/>'
        );
      case 'bob':
        return '<path d="M14.5 12C12 16 12 23 15 25.5L18.5 23.5Z" fill="' + b.hairColor + '" stroke="#1e293b" stroke-width="1.2"/>';
      default:
        return '';
    }
  }

  function buildHairFrontAndHatSVG(b) {
    let out = '';
    // Base front hair
    if (b.hairStyle === 'spiky') {
      out += '<path d="M15 16L14.5 9.5L18.5 11L21 6L24.5 9.5L28 6.2L30.5 10L34 8.5L34.5 14C30.5 11.2 22.5 10.8 15 16Z" fill="' + b.hairColor + '" stroke="#1e293b" stroke-width="1.2" stroke-linejoin="round"/>';
    } else if (b.hairStyle === 'slick_gray') {
      out += '<path d="M15 16C15 8.5 20.5 5.5 26.5 6C31.5 6.5 34.5 9.5 34.5 13.5C31 10.8 25.5 10.2 15 16Z" fill="' + b.hairColor + '" stroke="#1e293b" stroke-width="1.2"/>' +
             '<path d="M17 12.5Q22 8.5 28 9.2" stroke="#cbd5e1" stroke-width="1.3" stroke-linecap="round" fill="none"/>';
    } else if (b.hairStyle === 'bob') {
      out += '<path d="M14.5 16C15 8.8 20 6 25.8 6.2C31 6.4 34.5 9.8 34.5 14.5C31.5 11.8 26.5 11.2 23 11.8C19.5 12.4 17 13.8 14.5 16Z" fill="' + b.hairColor + '" stroke="#1e293b" stroke-width="1.2"/>';
    } else {
      out += '<path d="M15 15.5C15.5 8.8 20 6 25.8 6.2C31 6.5 34.5 9.8 34.5 13.8C31 11.2 26.5 10.6 23.2 11.2C19.8 11.8 17.2 13.2 15 15.5Z" fill="' + b.hairColor + '" stroke="#1e293b" stroke-width="1.2"/>';
    }

    // Headgear / Accessories
    if (b.accessory === 'non_la') {
      out +=
        '<path d="M9 12.5L24.5 1.8L40 12.5Z" fill="#fde68a" stroke="#78350f" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<path d="M13 12.5L24.5 2.5L36 12.5" stroke="#d97706" stroke-width="0.7" fill="none"/>' +
        '<path d="M16 12.5L19 23.5" stroke="#78350f" stroke-width="1" fill="none"/>';
    } else if (b.accessory === 'bandana_pink') {
      out +=
        '<path d="M15.5 11.5C19.5 7.5 28 7.5 33 11.5" stroke="#ec4899" stroke-width="3" stroke-linecap="round" fill="none"/>' +
        '<path d="M22.5 8L20 5.5L24 7L26.5 5L25.5 8.5Z" fill="#f472b6" stroke="#831843" stroke-width="0.9"/>';
    } else if (b.accessory === 'bandana_yellow') {
      out +=
        '<path d="M15.5 11.5C19.5 7.5 28 7.5 33 11.5" stroke="#facc15" stroke-width="3" stroke-linecap="round" fill="none"/>' +
        '<path d="M22.5 8L20 5.5L24 7L26.5 5L25.5 8.5Z" fill="#fde047" stroke="#854d0e" stroke-width="0.9"/>';
    } else if (b.accessory === 'bandana_purple') {
      out +=
        '<path d="M15.5 11.5C19.5 7.5 28 7.5 33 11.5" stroke="#a855f7" stroke-width="3" stroke-linecap="round" fill="none"/>' +
        '<path d="M22.5 8L20 5.5L24 7L26.5 5L25.5 8.5Z" fill="#c084fc" stroke="#581c87" stroke-width="0.9"/>';
    } else if (b.accessory === 'star_clip') {
      out += '<polygon points="20,9 20.8,10.8 22.8,11 21.3,12.2 21.7,14 20,13 18.3,14 18.7,12.2 17.2,11 19.2,10.8" fill="#facc15" stroke="#854d0e" stroke-width="0.8"/>';
    } else if (b.accessory === 'headband_navy') {
      out += '<path d="M15.5 12C20 9 28.5 9 33.8 11.8" stroke="#1e3a8a" stroke-width="2.6" stroke-linecap="round" fill="none"/>';
    } else if (b.accessory === 'curlers') {
      out +=
        '<rect x="13" y="6.2" width="4.4" height="3.2" rx="1.2" fill="#f472b6" stroke="#831843" stroke-width="0.9"/>' +
        '<rect x="18" y="4.2" width="4.8" height="3.4" rx="1.2" fill="#a855f7" stroke="#581c87" stroke-width="0.9"/>' +
        '<rect x="23.5" y="4" width="4.8" height="3.4" rx="1.2" fill="#f472b6" stroke="#831843" stroke-width="0.9"/>' +
        '<rect x="29" y="5.5" width="4.4" height="3.2" rx="1.2" fill="#a855f7" stroke="#581c87" stroke-width="0.9"/>';
    } else if (b.accessory === 'hair_clip') {
      out += '<rect x="18" y="10.2" width="4.2" height="1.8" rx="0.8" fill="#facc15" stroke="#854d0e" stroke-width="0.7"/>';
    } else if (b.accessory === 'bandana_black') {
      out +=
        '<path d="M15 11.5C16.5 6.5 22 5.2 27.5 5.6C31.5 6 34 8.2 34.2 11.5Z" fill="#27272a" stroke="#09090b" stroke-width="1.1"/>' +
        '<path d="M15 11L10.5 9.5M15 12L10.8 13.5" stroke="#27272a" stroke-width="1.8" stroke-linecap="round"/>';
    } else if (b.accessory === 'bandana_red') {
      out +=
        '<path d="M15.2 11.5C19.5 8.8 28.5 8.8 34 11.5L33.5 13.8C28 11.2 19.8 11.2 15.5 13.8Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1"/>' +
        '<path d="M15 12L10.5 10.5M15 13L11 14.5" stroke="#dc2626" stroke-width="1.8" stroke-linecap="round"/>';
    } else if (b.accessory === 'hardhat') {
      out +=
        '<path d="M14.5 11.2C15 5.2 20 3.6 25 3.8C30 4 33.8 6.8 34.2 11.2Z" fill="#facc15" stroke="#854d0e" stroke-width="1.2"/>' +
        '<path d="M13 11.2H36.5" stroke="#854d0e" stroke-width="1.9" stroke-linecap="round"/>';
    } else if (b.accessory === 'cap_blue' || b.accessory === 'cap_red') {
      const cFill = b.accessory === 'cap_red' ? '#dc2626' : '#334155';
      const cBrim = b.accessory === 'cap_red' ? '#991b1b' : '#1e293b';
      out +=
        '<path d="M15 11.2C16 5.5 21 4.2 26.5 4.6C31 5 33.5 7.5 33.8 11.2Z" fill="' + cFill + '" stroke="#0f172a" stroke-width="1.15"/>' +
        '<path d="M15 11.2L8.5 12" stroke="' + cBrim + '" stroke-width="2.5" stroke-linecap="round"/>';
    }
    return out;
  }

  function buildFaceAndExpressionSVG(b, isClapping) {
    let out = '';
    if (isClapping) {
      // Happy / proud eyes & eyebrows + big cheering smile
      out +=
        '<path d="M19.8 16Q22.8 13.2 25.4 16" stroke="#1e293b" stroke-width="1.6" stroke-linecap="round" fill="none"/>' +
        '<path d="M28.2 16Q30.8 13.2 33.2 16" stroke="#1e293b" stroke-width="1.6" stroke-linecap="round" fill="none"/>' +
        '<path d="M19.5 12.2Q22.5 10.6 25.2 12.2" stroke="#1e293b" stroke-width="1.4" stroke-linecap="round" fill="none"/>' +
        '<path d="M28.2 12.2Q30.8 10.6 33.2 12.2" stroke="#1e293b" stroke-width="1.4" stroke-linecap="round" fill="none"/>' +
        '<ellipse cx="19.5" cy="18.6" rx="1.8" ry="1" fill="#fb7185" opacity="0.55"/>' +
        '<ellipse cx="33.5" cy="18.6" rx="1.8" ry="1" fill="#fb7185" opacity="0.55"/>';

      if (b.beard === 'stubble') {
        out += '<path d="M18.5 21.5C20 24.5 24 25.5 28 24.8C30.5 24.2 32 22.8 32.5 21.2" stroke="#475569" stroke-width="1.2" stroke-dasharray="1 1.4" fill="none"/>';
      } else if (b.beard === 'mustache') {
        out += '<path d="M22.2 19.6Q24.8 18.2 26.8 19.6Q28.8 18.2 30.8 19.6" stroke="#334155" stroke-width="2" stroke-linecap="round" fill="none"/>';
      }

      out +=
        '<path d="M21.8 20.5Q26 25.2 30.2 20.5Z" fill="#991b1b" stroke="#1e293b" stroke-width="1.15" stroke-linejoin="round"/>' +
        '<path d="M23.4 22.2Q26 23.8 28.6 22.2" fill="#f87171"/>';
      return out;
    }

    // Expressive anime eyes (white sclera + colored iris + pupil + shine)
    out +=
      '<ellipse cx="22.8" cy="15.8" rx="2.7" ry="2.6" fill="#ffffff" stroke="#1e293b" stroke-width="1.1"/>' +
      '<circle cx="23.5" cy="15.9" r="1.45" fill="' + (b.eyeColor || '#451a03') + '"/>' +
      '<circle cx="23.8" cy="15.8" r="0.7" fill="#0f172a"/>' +
      '<circle cx="22.9" cy="15.1" r="0.5" fill="#ffffff"/>' +
      '<ellipse cx="30.6" cy="15.8" rx="2.6" ry="2.5" fill="#ffffff" stroke="#1e293b" stroke-width="1.1"/>' +
      '<circle cx="31.2" cy="15.9" r="1.4" fill="' + (b.eyeColor || '#451a03') + '"/>' +
      '<circle cx="31.5" cy="15.8" r="0.68" fill="#0f172a"/>' +
      '<circle cx="30.6" cy="15.1" r="0.48" fill="#ffffff"/>';

    // Thick furrowed angry eyebrows
    out +=
      '<path d="M19.5 12.2L25.2 14" stroke="#1e293b" stroke-width="1.6" stroke-linecap="round"/>' +
      '<path d="M33.2 12.2L28.2 14" stroke="#1e293b" stroke-width="1.6" stroke-linecap="round"/>';

    // Beard / Stubble / Mustache
    if (b.beard === 'stubble') {
      out += '<path d="M18.5 21.5C20 24.5 24 25.5 28 24.8C30.5 24.2 32 22.8 32.5 21.2" stroke="#475569" stroke-width="1.2" stroke-dasharray="1 1.4" fill="none"/>';
    } else if (b.beard === 'mustache') {
      out += '<path d="M22.2 19.6Q24.8 18.2 26.8 19.6Q28.8 18.2 30.8 19.6" stroke="#334155" stroke-width="2" stroke-linecap="round" fill="none"/>';
    }

    // Shouting open mouth with teeth & tongue
    out +=
      '<path d="M22.2 20.5C24.8 19.6 28.5 19.8 29.8 21.8C30.2 23.4 28.4 24.6 25.6 24.6C22.8 24.6 21.6 23 22.2 20.5Z" fill="#991b1b" stroke="#1e293b" stroke-width="1.15" stroke-linejoin="round"/>' +
      '<path d="M23.2 20.6H28.8" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round"/>' +
      '<path d="M23.8 23.4C25 22.5 27.2 22.6 28.2 23.6" fill="#f87171"/>';

    // Forehead anger vein
    out += '<path d="M20.5 10L21.5 11.2L22.5 10" stroke="#dc2626" stroke-width="0.9" stroke-linecap="round" fill="none"/>';
    return out;
  }

  function buildOutfitSVG(b) {
    let out = '<path d="M16.5 28.5C16.5 26.5 19.5 25.5 24 25.5C28.5 25.5 31.5 26.5 31.5 28.5L30.5 41H17.5L16.5 28.5Z" fill="' + b.shirtColor + '" stroke="#0f172a" stroke-width="1.3" stroke-linejoin="round"/>';

    if (b.outfit === 'baba') {
      out +=
        '<path d="M21 25.5L24 30.5L27 25.5" fill="#f8fafc" stroke="#1e293b" stroke-width="0.9"/>' +
        '<circle cx="20" cy="33" r="1" fill="#99f6e4"/><circle cx="27" cy="35" r="1" fill="#99f6e4"/>';
    } else if (b.outfit === 'apron_green' || b.outfit === 'apron_blue' || b.outfit === 'apron_dark' || b.outfit === 'apron_cream') {
      const aCol = b.outfit === 'apron_green' ? '#16a34a' : b.outfit === 'apron_blue' ? '#2563eb' : b.outfit === 'apron_dark' ? '#334155' : '#e7d3b3';
      out +=
        '<path d="M19.5 27.5H28.5L30 41.2H18Z" fill="' + aCol + '" stroke="#1e293b" stroke-width="1.15" stroke-linejoin="round"/>' +
        '<rect x="21" y="34.5" width="6" height="3.5" rx="0.8" fill="rgba(255,255,255,0.22)" stroke="#1e293b" stroke-width="0.7"/>';
    } else if (b.outfit === 'suit_pink') {
      out +=
        '<path d="M22 26L24 31L26 26" fill="#fbcfe8" stroke="#831843" stroke-width="0.9"/>' +
        '<path d="M24 31V41" stroke="#9d174d" stroke-width="1"/>';
    } else if (b.outfit === 'sport') {
      out += '<path d="M24 26V41" stroke="#ffffff" stroke-width="1.3"/><circle cx="24" cy="30" r="1.2" fill="#cbd5e1" stroke="#1e293b" stroke-width="0.7"/>';
    } else if (b.outfit === 'pajama') {
      out += '<circle cx="20.5" cy="31" r="1.1" fill="#fce7f3"/><circle cx="27" cy="33" r="1.1" fill="#fce7f3"/><circle cx="22" cy="37" r="1.1" fill="#fce7f3"/>';
    } else if (b.outfit === 'leopard') {
      out += '<circle cx="20" cy="30" r="1.2" fill="#78350f"/><circle cx="27" cy="31.5" r="1.3" fill="#78350f"/><circle cx="23" cy="35" r="1.2" fill="#78350f"/><rect x="17.5" y="37" width="13" height="4" fill="#1e293b"/>';
    } else if (b.outfit === 'overalls') {
      out += '<path d="M18.8 27H21V31.5H27V27H29.2L30.2 41H17.8Z" fill="#2563eb" stroke="#1e3a8a" stroke-width="1.1" stroke-linejoin="round"/>';
    } else if (b.outfit === 'hivis') {
      out += '<rect x="17" y="30" width="14" height="2.4" fill="#fef08a"/><rect x="17" y="35" width="14" height="2.4" fill="#fef08a"/>';
    } else if (b.outfit === 'floral') {
      out += '<circle cx="20.5" cy="31" r="1.6" fill="#fde047"/><circle cx="27" cy="33" r="1.6" fill="#fb7185"/><circle cx="22" cy="37.5" r="1.5" fill="#ffffff"/>';
    } else if (b.outfit === 'tie') {
      out += '<path d="M24 27L22.8 35.5L24 37.5L25.2 35.5Z" fill="#334155" stroke="#0f172a" stroke-width="0.8"/>';
    } else if (b.outfit === 'leather_vest') {
      out += '<path d="M17 26.5H21.2V41H17.5ZM26.8 26.5H31L30.5 41H26.8Z" fill="#78350f" stroke="#451a03" stroke-width="1"/>';
    } else if (b.outfit === 'polo_towel') {
      out += '<rect x="25.5" y="25.5" width="3.6" height="8.5" rx="1" fill="#ffffff" stroke="#64748b" stroke-width="0.9"/>';
    } else if (b.outfit === 'tank') {
      out += '<path d="M17.5 28C19.5 25.5 22 26 24 28.5C26 26 28.5 25.5 30.5 28" stroke="#94a3b8" stroke-width="1.3" fill="none"/>';
    }
    return out;
  }

  const BOSS_ICONS = [
    // --- 10 FEMALE BOSSES (matching row 1 of sheet 1 + row 1 of sheet 2) ---
    {
      id: 'boss_f_01',
      gender: 'female',
      name: 'Cô Bà Ba Nón Lá',
      outfitLabel: 'Nón lá + Áo bà ba xanh',
      propLabel: 'Gậy tre',
      hairStyle: 'low_bun',
      hairColor: '#1e293b',
      accessory: 'non_la',
      shirtColor: '#14b8a6',
      outfit: 'baba',
      pantsColor: '#1e293b',
      prop: 'bamboo',
      skinColor: '#fed7aa'
    },
    {
      id: 'boss_f_02',
      gender: 'female',
      name: 'Chị Chủ Tạp Dề',
      outfitLabel: 'Bandana hồng + Tạp dề xanh',
      propLabel: 'Roi tre',
      hairStyle: 'high_bun',
      hairColor: '#9f1239',
      accessory: 'bandana_pink',
      shirtColor: '#f8fafc',
      outfit: 'apron_green',
      pantsColor: '#2563eb',
      prop: 'whisk',
      skinColor: '#fed7aa'
    },
    {
      id: 'boss_f_03',
      gender: 'female',
      name: 'Nữ Sếp Vest Hồng',
      outfitLabel: 'Vest hồng + Kẹp sao vàng',
      propLabel: 'Chỉ tay quát',
      hairStyle: 'ponytail',
      hairColor: '#b45309',
      accessory: 'star_clip',
      shirtColor: '#ec4899',
      outfit: 'suit_pink',
      pantsColor: '#db2777',
      prop: 'point',
      skinColor: '#ffedd5'
    },
    {
      id: 'boss_f_04',
      gender: 'female',
      name: 'Bà Chủ Lăn Bột',
      outfitLabel: 'Bandana vàng + Tạp dề xanh',
      propLabel: 'Cây lăn bột',
      hairStyle: 'high_bun',
      hairColor: '#573620',
      accessory: 'bandana_yellow',
      shirtColor: '#facc15',
      outfit: 'apron_blue',
      pantsColor: '#1e293b',
      prop: 'rolling_pin',
      skinColor: '#fed7aa'
    },
    {
      id: 'boss_f_05',
      gender: 'female',
      name: 'HLV Thể Thao Nữ',
      outfitLabel: 'Đồ thể thao xanh + Còi',
      propLabel: 'Gậy tre',
      hairStyle: 'spiky',
      hairColor: '#9a3412',
      accessory: 'headband_navy',
      shirtColor: '#1e3a8a',
      outfit: 'sport',
      pantsColor: '#1e3a8a',
      prop: 'bamboo',
      skinColor: '#fed7aa'
    },
    {
      id: 'boss_f_06',
      gender: 'female',
      name: 'Bà Chủ Lô Cuốn',
      outfitLabel: 'Đồ ngủ hồng + Lô cuốn',
      propLabel: 'Gậy tre',
      hairStyle: 'low_bun',
      hairColor: '#4b2e22',
      accessory: 'curlers',
      shirtColor: '#f472b6',
      outfit: 'pajama',
      pantsColor: '#f472b6',
      prop: 'bamboo',
      skinColor: '#ffedd5'
    },
    {
      id: 'boss_f_07',
      gender: 'female',
      name: 'Sếp Da Báo Loa Đỏ',
      outfitLabel: 'Áo da báo + Chổi lông gà',
      propLabel: 'Loa đỏ',
      hairStyle: 'ponytail',
      hairColor: '#facc15',
      accessory: '',
      shirtColor: '#f59e0b',
      outfit: 'leopard',
      pantsColor: '#1e293b',
      backProp: 'duster',
      prop: 'megaphone_red',
      skinColor: '#ffedd5'
    },
    {
      id: 'boss_f_08',
      gender: 'female',
      name: 'Cô Chủ Gậy Móc',
      outfitLabel: 'Tóc bím đỏ + Áo caro',
      propLabel: 'Gậy móc + Chỉ tay',
      hairStyle: 'braid',
      hairColor: '#c2410c',
      accessory: '',
      shirtColor: '#a16207',
      outfit: 'plain',
      pantsColor: '#1d4ed8',
      backProp: 'hook_cane',
      prop: 'point',
      skinColor: '#fed7aa'
    },
    {
      id: 'boss_f_09',
      gender: 'female',
      name: 'Chị Tóc Xoăn Tím',
      outfitLabel: 'Tóc xoăn tím + Tạp dề kem',
      propLabel: 'Cây lăn bột',
      hairStyle: 'curly_puff',
      hairColor: '#4c1d95',
      accessory: 'bandana_purple',
      shirtColor: '#e2e8f0',
      outfit: 'apron_cream',
      pantsColor: '#1e293b',
      prop: 'rolling_pin',
      skinColor: '#fed7aa'
    },
    {
      id: 'boss_f_10',
      gender: 'female',
      name: 'Cô Chủ Yếm Jean',
      outfitLabel: 'Áo vàng + Yếm jean',
      propLabel: 'Roi tre',
      hairStyle: 'bob',
      hairColor: '#ea580c',
      accessory: 'hair_clip',
      shirtColor: '#facc15',
      outfit: 'overalls',
      pantsColor: '#2563eb',
      prop: 'whisk',
      skinColor: '#ffedd5'
    },

    // --- 10 MALE BOSSES (matching row 2 of sheet 1 + row 2 of sheet 2) ---
    {
      id: 'boss_m_01',
      gender: 'male',
      name: 'Anh Chủ Khăn Đen',
      outfitLabel: 'Khăn đen + Tạp dề đen',
      propLabel: 'Gậy tre',
      hairStyle: 'short',
      hairColor: '#1e293b',
      beard: 'stubble',
      accessory: 'bandana_black',
      shirtColor: '#dc2626',
      outfit: 'apron_dark',
      pantsColor: '#334155',
      prop: 'bamboo',
      skinColor: '#fdba74'
    },
    {
      id: 'boss_m_02',
      gender: 'male',
      name: 'Chú Chủ Ria Mép',
      outfitLabel: 'Áo polo xám + Khăn vai',
      propLabel: 'Gậy tre',
      hairStyle: 'slick_gray',
      hairColor: '#334155',
      beard: 'mustache',
      accessory: '',
      shirtColor: '#94a3b8',
      outfit: 'polo_towel',
      pantsColor: '#57534e',
      prop: 'bamboo',
      skinColor: '#fdba74'
    },
    {
      id: 'boss_m_03',
      gender: 'male',
      name: 'Đốc Công Mũ Vàng',
      outfitLabel: 'Mũ bảo hộ + Áo phản quang',
      propLabel: 'Loa đỏ + Gậy tre',
      hairStyle: 'short',
      hairColor: '#1e293b',
      accessory: 'hardhat',
      shirtColor: '#f97316',
      outfit: 'hivis',
      pantsColor: '#1e40af',
      backProp: 'bamboo_waist',
      prop: 'megaphone_red',
      skinColor: '#fed7aa'
    },
    {
      id: 'boss_m_04',
      gender: 'male',
      name: 'Quản Lý Nón Ngược',
      outfitLabel: 'Nón ngược + Áo jean',
      propLabel: 'Que chỉ + Sổ kẹp',
      hairStyle: 'spiky',
      hairColor: '#78350f',
      accessory: 'cap_blue',
      shirtColor: '#3b82f6',
      outfit: 'plain',
      pantsColor: '#1e293b',
      backProp: 'clipboard',
      prop: 'pointer',
      skinColor: '#fed7aa'
    },
    {
      id: 'boss_m_05',
      gender: 'male',
      name: 'Đại Ca Gile Da',
      outfitLabel: 'Áo gile da nâu + Jean',
      propLabel: 'Gậy tre',
      hairStyle: 'spiky',
      hairColor: '#ca8a04',
      accessory: '',
      shirtColor: '#f8fafc',
      outfit: 'leather_vest',
      pantsColor: '#2563eb',
      prop: 'bamboo',
      skinColor: '#fed7aa'
    },
    {
      id: 'boss_m_06',
      gender: 'male',
      name: 'Ông Chủ Ba Lỗ',
      outfitLabel: 'Áo ba lỗ trắng + Quần đùi',
      propLabel: 'Gậy tre',
      hairStyle: 'spiky',
      hairColor: '#1e293b',
      beard: 'stubble',
      accessory: '',
      shirtColor: '#f8fafc',
      outfit: 'tank',
      pantsColor: '#78716c',
      prop: 'bamboo',
      skinColor: '#fdba74'
    },
    {
      id: 'boss_m_07',
      gender: 'male',
      name: 'Sếp Sơ Mi Hoa',
      outfitLabel: 'Sơ mi hoa nhiệt đới',
      propLabel: 'Loa bạc + Gậy tre',
      hairStyle: 'slick_gray',
      hairColor: '#334155',
      accessory: '',
      shirtColor: '#0284c7',
      outfit: 'floral',
      pantsColor: '#1e293b',
      backProp: 'bamboo_left',
      prop: 'megaphone_silver',
      skinColor: '#fed7aa'
    },
    {
      id: 'boss_m_08',
      gender: 'male',
      name: 'Sếp Văn Phòng',
      outfitLabel: 'Sơ mi trắng + Cà vạt',
      propLabel: 'Que chỉ + Sổ kẹp',
      hairStyle: 'spiky',
      hairColor: '#1e293b',
      accessory: '',
      shirtColor: '#f8fafc',
      outfit: 'tie',
      pantsColor: '#334155',
      backProp: 'clipboard',
      prop: 'pointer',
      skinColor: '#ffedd5'
    },
    {
      id: 'boss_m_09',
      gender: 'male',
      name: 'Anh Hai Khăn Đỏ',
      outfitLabel: 'Bandana đỏ + Đồ bảo hộ xanh',
      propLabel: 'Vác gậy + Chỉ tay',
      hairStyle: 'spiky',
      hairColor: '#eab308',
      accessory: 'bandana_red',
      shirtColor: '#15803d',
      outfit: 'plain',
      pantsColor: '#166534',
      prop: 'shoulder_bamboo',
      skinColor: '#fed7aa'
    },
    {
      id: 'boss_m_10',
      gender: 'male',
      name: 'Thanh Niên Nón Đỏ',
      outfitLabel: 'Nón đỏ ngược + Đồ thể thao',
      propLabel: 'Gậy tre',
      hairStyle: 'spiky',
      hairColor: '#78350f',
      accessory: 'cap_red',
      shirtColor: '#dc2626',
      outfit: 'sport',
      pantsColor: '#dc2626',
      prop: 'bamboo',
      skinColor: '#fed7aa'
    }
  ];

  const APPROVED_BOSS_IDS = [
    'boss_f_01',
    'boss_f_02',
    'boss_f_03',
    'boss_f_04',
    'boss_f_05',
    'boss_f_06',
    'boss_f_09',
    'boss_f_10',
    'boss_m_01',
    'boss_m_02',
    'boss_m_04',
    'boss_m_05',
    'boss_m_06',
    'boss_m_08',
    'boss_m_10'
  ];

  function getBossById(id) {
    return BOSS_ICONS.find(function (b) { return b.id === id; }) || BOSS_ICONS[0];
  }

  function getBossesByGender(gender) {
    const g = gender === 'male' ? 'male' : gender === 'mixed' ? 'mixed' : 'female';
    const approvedSet = new Set(APPROVED_BOSS_IDS);
    const filtered = BOSS_ICONS.filter(function (b) {
      if (!approvedSet.has(b.id)) return false;
      if (g === 'mixed') return true;
      return b.gender === g;
    });
    return filtered.length ? filtered : [BOSS_ICONS[0]];
  }

  function getGlobalMinuteBossTick() {
    return Math.floor(Date.now() / 60000);
  }

  function getRotatedBossForRace(gender, _rowIdx, rotationTick) {
    const pool = getBossesByGender(gender);
    const tick = rotationTick !== undefined && rotationTick !== null
      ? Math.max(0, Math.trunc(Number(rotationTick) || 0))
      : getGlobalMinuteBossTick();
    const idx = tick % pool.length;
    return pool[idx] || pool[0];
  }

  function getFinishedBossForSummary(gender, _rowIdx, finishDateISO) {
    const pool = getBossesByGender(gender);
    const dStr = String(finishDateISO || '').trim();
    let daySlot = 0;
    if (/^\d{4}-\d{2}-\d{2}$/.test(dStr)) {
      const ms = Date.parse(dStr + 'T00:00:00Z');
      if (Number.isFinite(ms)) daySlot = Math.max(0, Math.floor(ms / 86400000));
    }
    const idx = daySlot % pool.length;
    return pool[idx] || pool[0];
  }

  function renderBossSVG(idOrDef, opts) {
    const b = typeof idOrDef === 'string' ? getBossById(idOrDef) : (idOrDef || BOSS_ICONS[0]);
    const o = opts || {};
    const speed = Math.max(0.25, Math.min(4, Number(o.speedMultiplier) || 1));
    const isPaused = Boolean(o.isPaused);
    const isClapping = Boolean(o.isClapping || o.state === 'finished');
    const facing = o.facing === 'left' ? 'left' : 'right';
    const extraCls = o.className ? ' ' + o.className : '';
    const styleStr = '--boss-speed:' + speed + ';';
    const flipWrapOpen = facing === 'left' ? '<g transform="translate(64,0) scale(-1,1)">' : '';
    const flipWrapClose = facing === 'left' ? '</g>' : '';

    if (isClapping) {
      return (
        '<svg class="salary-race-boss-svg boss-animated-svg is-clapping' + (isPaused ? ' is-paused' : '') + extraCls + '" ' +
        'style="' + styleStr + '" viewBox="0 0 64 52" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
        flipWrapOpen +
        '  <ellipse cx="24" cy="48.5" rx="13" ry="2.2" fill="#cbd5e1" opacity="0.85"/>' +
        '  <g class="boss-clap-body">' +
        '    <path d="M20 41L18.5 47" stroke="' + (b.pantsColor || '#1e293b') + '" stroke-width="3.6" stroke-linecap="round"/>' +
        '    <path d="M28 41L29.5 47" stroke="' + (b.pantsColor || '#1e293b') + '" stroke-width="3.6" stroke-linecap="round"/>' +
        '    <ellipse cx="18" cy="47.5" rx="2.4" ry="1.2" fill="#0f172a"/>' +
        '    <ellipse cx="30" cy="47.5" rx="2.4" ry="1.2" fill="#0f172a"/>' +
        buildOutfitSVG(b) +
        buildHairBackSVG(b) +
        '    <circle cx="24.5" cy="16.5" r="10.2" fill="' + b.skinColor + '" stroke="#1e293b" stroke-width="1.4"/>' +
        '    <circle cx="14.5" cy="17.2" r="2" fill="' + b.skinColor + '" stroke="#1e293b" stroke-width="1.1"/>' +
        buildFaceAndExpressionSVG(b, true) +
        buildHairFrontAndHatSVG(b) +
        '    <g class="boss-clap-arm-left">' +
        '      <path d="M17.5 30L26 31L34.5 28.5" stroke="#1e293b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
        '      <circle cx="35.2" cy="28.3" r="2.1" fill="' + b.skinColor + '" stroke="#1e293b" stroke-width="1.1"/>' +
        '    </g>' +
        '    <g class="boss-clap-arm-right">' +
        '      <path d="M30.5 29.5L36 29.2" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/>' +
        '      <circle cx="36.8" cy="29.1" r="2.1" fill="' + b.skinColor + '" stroke="#1e293b" stroke-width="1.1"/>' +
        '    </g>' +
        '    <g class="boss-clap-sparks">' +
        '      <polygon points="41,19 41.7,20.7 43.5,21 42,22.2 42.4,24 41,23 39.6,24 40,22.2 38.5,21 40.3,20.7" fill="#facc15"/>' +
        '      <polygon points="47,26 47.6,27.3 49,27.5 47.9,28.4 48.2,29.8 47,29 45.8,29.8 46.1,28.4 45,27.5 46.4,27.3" fill="#fde047"/>' +
        '      <path d="M38 22L40 19.5M43 24.5L46 23.2M42.5 32.5L45 34.5" stroke="#f59e0b" stroke-width="1.4" stroke-linecap="round"/>' +
        '    </g>' +
        '  </g>' +
        '  <g class="boss-clap-hearts">' +
        '    <path class="boss-clap-heart boss-clap-heart-1" d="M35.5 21.5C35.5 19.9 32.9 19.5 31.9 21.2C30.9 22.9 32.5 25 35.5 27.1C38.5 25 40.1 22.9 39.1 21.2C38.1 19.5 35.5 19.9 35.5 21.5Z" fill="#fb7185"/>' +
        '    <path class="boss-clap-heart boss-clap-heart-2" d="M38 22.5C38 21 35.6 20.7 34.7 22.2C33.8 23.7 35.3 25.6 38 27.5C40.7 25.6 42.2 23.7 41.3 22.2C40.4 20.7 38 21 38 22.5Z" fill="#f472b6"/>' +
        '    <path class="boss-clap-heart boss-clap-heart-3" d="M34 20.8C34 19.3 31.6 19 30.7 20.5C29.8 22 31.3 23.9 34 25.8C36.7 23.9 38.2 22 37.3 20.5C36.4 19 34 19.3 34 20.8Z" fill="#f43f5e"/>' +
        '  </g>' +
        flipWrapClose +
        '</svg>'
      );
    }

    return (
      '<svg class="salary-race-boss-svg boss-animated-svg' + (isPaused ? ' is-paused' : '') + extraCls + '" ' +
      'style="' + styleStr + '" viewBox="0 0 64 52" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      flipWrapOpen +
      '  <ellipse cx="24" cy="48.5" rx="13" ry="2.2" fill="#cbd5e1" opacity="0.85"/>' +
      '  <g class="boss-body-bounce">' +
      buildBackPropSVG(b) +
      '    <path d="M16.5 30L12.5 35.5L14 38" stroke="#1e293b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
      '    <circle cx="14.2" cy="38.2" r="1.9" fill="' + b.skinColor + '" stroke="#1e293b" stroke-width="1.1"/>' +
      '    <path d="M20 41L18 47" stroke="' + (b.pantsColor || '#1e293b') + '" stroke-width="3.6" stroke-linecap="round"/>' +
      '    <path d="M28 41L30.5 47" stroke="' + (b.pantsColor || '#1e293b') + '" stroke-width="3.6" stroke-linecap="round"/>' +
      '    <ellipse cx="17.5" cy="47.5" rx="2.4" ry="1.2" fill="#0f172a"/>' +
      '    <ellipse cx="31" cy="47.5" rx="2.4" ry="1.2" fill="#0f172a"/>' +
      buildOutfitSVG(b) +
      '    <g class="boss-head-shake">' +
      buildHairBackSVG(b) +
      '      <circle cx="24.5" cy="16.5" r="10.2" fill="' + b.skinColor + '" stroke="#1e293b" stroke-width="1.4"/>' +
      '      <circle cx="14.5" cy="17.2" r="2" fill="' + b.skinColor + '" stroke="#1e293b" stroke-width="1.1"/>' +
      buildFaceAndExpressionSVG(b, false) +
      buildHairFrontAndHatSVG(b) +
      '      <g class="boss-sweat-drops">' +
      '        <path d="M36.5 13C36.5 13 38.2 14.5 38.2 15.3C38.2 16 37.6 16.4 37 16.2C36.3 16 36.5 13 36.5 13Z" fill="#bae6fd" stroke="#0284c7" stroke-width="0.7"/>' +
      '        <path d="M36.8 6.5L39.5 4.8M37.5 9.2L40.8 8.8" stroke="#f59e0b" stroke-width="1.3" stroke-linecap="round"/>' +
      '      </g>' +
      '    </g>' +
      '  </g>' +
      '  <g class="boss-whip-arm">' +
      '    <path d="M30.5 29.5L38.5 27.5" stroke="#1e293b" stroke-width="3.1" stroke-linecap="round"/>' +
      '    <circle cx="39.2" cy="27.4" r="2.1" fill="' + b.skinColor + '" stroke="#1e293b" stroke-width="1.1"/>' +
      buildPropSVG(b.prop) +
      '    <g class="boss-whip-slash">' +
      '      <path d="M53.5 9.5C55.5 13 55.8 16.8 54.5 20.5" stroke="#64748b" stroke-width="1.4" stroke-linecap="round"/>' +
      '      <path d="M57 11.5C58.5 14.2 58.6 17 57.5 19.5" stroke="#94a3b8" stroke-width="1.2" stroke-linecap="round"/>' +
      '      <path d="M51 6.2L55 5.5" stroke="#f59e0b" stroke-width="1.4" stroke-linecap="round"/>' +
      '    </g>' +
      '  </g>' +
      flipWrapClose +
      '</svg>'
    );
  }

  App.bossIcons = {
    BOSS_ICONS: BOSS_ICONS,
    APPROVED_BOSS_IDS: APPROVED_BOSS_IDS,
    getBossById: getBossById,
    getBossesByGender: getBossesByGender,
    getGlobalMinuteBossTick: getGlobalMinuteBossTick,
    getRotatedBossForRace: getRotatedBossForRace,
    getFinishedBossForSummary: getFinishedBossForSummary,
    renderBossSVG: renderBossSVG
  };
})(typeof window !== 'undefined' ? window : globalThis);

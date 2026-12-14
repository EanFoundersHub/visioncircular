// Duraciones verificadas en el inventario de VC_CARGAS. Las claves son SHA-256 del nombre normalizado.
const vcSessionHours = (() => {
  const durations = new Map([
    ["43865788660afecd3655c8e68cb7bb868a79e6744313eae9a9ad042da0a1e948",3826],
    ["cb1299df3fee53056252900873408b9ab795e00d931289c62a9061fe1239bcb1",3826],
    ["3c7c37c5cc4e4e70ba5123f13aa7687a4882759f975483eaaf6ada1b75f007b6",6558],
    ["c09e1e44671964120cf5e9bab6be4623cc4fa6840ab4aca33e13de2406791a68",3276],
    ["ae89995a5b2c9c6a9ea795e2c59edfa1c68b7af164ef53d8ae23d69df8893563",3276],
    ["89505b3449685be15d216a30012b82cc04e63e2a9340e132ddc3b25de4dc0a80",4391],
    ["bd57a9deff4f2186682952f9024500282bfa510198d25dcf27903d7ddc5d3a44",3385],
    ["e12bc3d2a44a8e48ad8da189f324db0a7982744f6ad9c6a4a361084da549d687",3334],
    ["271d813363d3c1f38d4c93e9ea1fbdb6d808a80079445c8372e46f351af2fa27",3403],
    ["e76f6d63a6916c34b95869e38ea298e57c8ff3be967161b67a176ba096c7dc5e",4117],
    ["efee2c92f05661e472bd5cdf1b70ca7594b5b00b83d701d3db15da168967ab2b",1799],
    ["b96ba5f827fb03d86c3e9cd54154856920170c36602f736f9d186978664a4cf6",1799],
    ["574f737f786c007ce5a93ff45697060c91f81619dfc3b20c8939d79a22a9b69a",1799],
    ["bc31c1880605e58c78c6f76607bab0f302802095abae4e64c82631b9fcc15f0d",1799],
    ["f3c3d1997c878ed8fe70064fe46ac731f6aceb29eebcab720e44c5b761606283",1799],
    ["ff3b40c24a77d139b95cb3581cc80ce2d5e24da996b4b719d6018eeb70a59970",6786],
    ["dc4bacd66a9cc784c6bd43d952a9f4c8bd691a960dd0ea1072f7465734af2d9a",1796],
    ["fcce3c52b15aa9c34ccf98c6dfc1c061cb0ba185aef811e747a6dace95490e71",3750],
    ["0e59b9bc289fbc5dafdc2f268e580030b3699314f5fc17f2056294715558a6f7",3425],
    ["c73f86e1eb23ee1d6f09c64740aa17e766bd47621a482bf74e1fffc15ee936c1",3495],
    ["3210f1bf354e90cbc2d67256682699070729bc79ea46fff3c6bfca29089fbd1e",3385],
    ["617cf252009140d1af1bdce29f4aa435c819c7f8b0fc5f6e53ef4a9f7e20b573",6481],
    ["c25095db97d93c9d77d564293073cb32c75a38e9436841da28fa46a0099a5576",3987],
    ["705d850a4e9dcbb3a4837da8f17e70c49ab7b66d774c90c74bd6ca2233286939",4707],
    ["8dd2147a6be5f0e383fc80f3a8801090a15eecfd5260de96d1e918df6cc8bd46",4020],
    ["faaa3bf4ca1e8276470fcddb557d2f5863aaf887296e38a43b5e6c559af1e149",4507],
    ["434bfe0a8d81d48f0d89dc38dc36442713d77b5de6463bcb8ab7683dfc674dbd",4507],
    ["0197f47c9dee8bbc632446a6c6c3f987a716b7dccfd81d5649cdf0676abaa2e3",4507]
  ]);
  // Correcciones de duración por ID de bitácora. Prevalecen sobre las horas impartidas.
  const verifiedDurationOverrides = new Map([
    ["20",3600],
    ["43",3096],
    ["44",2857],
    ["26",3600],
    ["32",3427],
    ["33",1930],
    ["41",3600],
    ["34",3600],
    ["35",1052],
    ["36",2870],
    ["37",3535],
    ["51",2712],
    ["52",3175],
    ["53",3024],
    ["50",3659],
    ["47",3981],
    ["48",3589],
    ["42",5250],
    ["54",4337]
  ]);
  // IDs registrados en SharePoint. Los videos numerados se cotejaron por empresa y orden o fecha de sesión.
  const verifiedSessions = new Map([
    ["7",3826],
    ["8",6558],
    ["10",3276],
    ["11",4391],
    ["12",3385],
    ["13",3334],
    ["15",3403],
    ["18",4117],
    ["21",6786],
    ["22",1796],
    ["23",3750],
    ["24",3425],
    ["25",3495],
    ["29",3987],
    ["31",4707],
    ...verifiedDurationOverrides
  ]);
  const secondsByFile = new WeakMap();
  const nameKey = value => String(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
  const mentorKey = value => nameKey(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  async function indexFiles(files, getName) {
    if (!globalThis.crypto?.subtle) return;
    const encoder = new TextEncoder();
    await Promise.all(files.map(async file => {
      if (!file || typeof file !== 'object') return;
      const type = mentorKey(file.TipoArchivo ?? file.tipoArchivo);
      if (type === 'transcripcion') return;
      const name = nameKey(getName(file)).replace(/^~tmp[\da-f]{2}_/i, '');
      if (!name) return;
      const digest = await crypto.subtle.digest('SHA-256', encoder.encode(name));
      const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      if (durations.has(hash)) secondsByFile.set(file, durations.get(hash));
    }));
  }

  const hoursHeader = /^Horas impartidas: ([0-9]+(?:[.,][0-9]+)?)\r?\n\r?\n/;
  const advances = session => String(session?.['Avances de la sesión'] ?? session?.['Avances de la sesion'] ?? session?.Avances ?? session?.field_6 ?? '');

  function hoursToSeconds(value) {
    const input = String(value ?? '').trim();
    if (!/^[0-9]+(?:[.,][0-9]+)?$/.test(input)) return 0;
    const seconds = Math.round(Number(input.replace(',', '.')) * 3600);
    return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : 0;
  }

  function reportedSeconds(session) {
    return hoursToSeconds(advances(session).match(hoursHeader)?.[1]);
  }

  function sessionSeconds(files, bitacoraId, mentor, session) {
    const id = String(Number(bitacoraId));
    const verified = verifiedSessions.get(id);
    if (verifiedDurationOverrides.has(id)) return verified;
    const reported = reportedSeconds(session);
    if (reported) return reported;
    const person = mentorKey(mentor);
    if (/\bfelipe\b.*\bcaballero\b/.test(person)) return 0;
    if (verified) return verified;
    // Una bitácora cuenta una vez aunque tenga varias copias de su grabación.
    return files.reduce((maximum, file) => Math.max(maximum, secondsByFile.get(file) || 0), 0);
  }

  function summarize(sessions, filesForSession, mentorForSession, idForSession, bitacoraForSession = session => session) {
    const mentors = new Map();
    const seen = new Set();
    for (const session of sessions) {
      const id = idForSession(session);
      if (id && seen.has(String(id))) continue;
      if (id) seen.add(String(id));
      const mentor = String(mentorForSession(session) || '').trim() || 'Sin mentor registrado';
      const key = /^carlos alejandro espejo (?:v|villarraga|villa)$/.test(mentorKey(mentor))
        ? 'carlos alejandro espejo' : mentorKey(mentor);
      const total = mentors.get(key) || { mentor, seconds: 0, matched: 0, total: 0 };
      const seconds = sessionSeconds(filesForSession(session), id, mentor, bitacoraForSession(session));
      total.total++;
      total.matched += Number(seconds > 0);
      total.seconds += seconds;
      mentors.set(key, total);
    }
    return [...mentors.values()].sort((a, b) => b.seconds - a.seconds || a.mentor.localeCompare(b.mentor, 'es'));
  }

  function format(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    return hours + ':' + String(minutes).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
  }

  function label(total) {
    const duration = total.matched ? format(total.seconds) : 'Sin duración registrada';
    return duration + ' · ' + total.matched + ' de ' + total.total + ' sesiones con duración';
  }

  return {
    indexFiles, sessionSeconds, summarize, format, label, hoursToSeconds, reportedSeconds,
    cleanAdvances: value => String(value ?? '').replace(hoursHeader, '')
  };
})();

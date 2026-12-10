// Duraciones verificadas en el inventario de VC_CARGAS. Las claves son SHA-256 del nombre normalizado.
const vcSessionHours = (() => {
  const durations = new Map([
    ["435f08020910f49f3fba607dfa1f255d092216eab502998cf67bfbfe14ee47d9",6686],
    ["a7bc10814a29216e0aa7ff760c890aa00bd392491ef4a69bf36029ab14f69b74",6014],
    ["30b54e775dbb18d37c8cd5619a8f2263198545b121f5154f2e9f75e0b427f44a",6014],
    ["e36c88cb2f7c1381808a043c67292efddd495b502b456eb022716656ba0db129",6014],
    ["3e6377aeffa9848c6bfb7e8c19ba06d7a2cdf3170f832e89817561ea7109aa99",6014],
    ["a3f055d7396f690abfe4d096e81e72bcca2160e06a8456bda2e3abd8ccaf4381",6014],
    ["7caf2b0f253a6ad7116101072c847015d237d40c9c24bd9a982ed94a9b31e5ee",6014],
    ["43865788660afecd3655c8e68cb7bb868a79e6744313eae9a9ad042da0a1e948",3826],
    ["cb1299df3fee53056252900873408b9ab795e00d931289c62a9061fe1239bcb1",3826],
    ["a0e02d02c9153a934905fafd8944c0b178ff029d09d3e463e999dd9e628da399",3334],
    ["3c7c37c5cc4e4e70ba5123f13aa7687a4882759f975483eaaf6ada1b75f007b6",6558],
    ["91193e4057e56d473e46a4ccea9a98318716ed783903cfb4cba2fd63581ebd72",4],
    ["c09e1e44671964120cf5e9bab6be4623cc4fa6840ab4aca33e13de2406791a68",3276],
    ["ae89995a5b2c9c6a9ea795e2c59edfa1c68b7af164ef53d8ae23d69df8893563",3276],
    ["89505b3449685be15d216a30012b82cc04e63e2a9340e132ddc3b25de4dc0a80",4391],
    ["bd57a9deff4f2186682952f9024500282bfa510198d25dcf27903d7ddc5d3a44",3385],
    ["e12bc3d2a44a8e48ad8da189f324db0a7982744f6ad9c6a4a361084da549d687",3334],
    ["3d148803540ef0ec10ee57d368bca35d5b0ae41ea05293ab7d34f932bae761ac",6],
    ["271d813363d3c1f38d4c93e9ea1fbdb6d808a80079445c8372e46f351af2fa27",3403],
    ["11a05de529652dac06cb414da2a152382def255a50463f47a577821f65ea0778",6],
    ["17088a867e6c4a3354647321a09402574da438243127d8e8a3ba3bc2648b8e7b",70],
    ["e76f6d63a6916c34b95869e38ea298e57c8ff3be967161b67a176ba096c7dc5e",4117],
    ["efee2c92f05661e472bd5cdf1b70ca7594b5b00b83d701d3db15da168967ab2b",1799],
    ["b96ba5f827fb03d86c3e9cd54154856920170c36602f736f9d186978664a4cf6",1799],
    ["574f737f786c007ce5a93ff45697060c91f81619dfc3b20c8939d79a22a9b69a",1799],
    ["bc31c1880605e58c78c6f76607bab0f302802095abae4e64c82631b9fcc15f0d",1799],
    ["f3c3d1997c878ed8fe70064fe46ac731f6aceb29eebcab720e44c5b761606283",1799],
    ["91dee47fa580b79061a1ab7763deba38820a54c3bc445d7b9a5e5c1fd27e9bc0",426],
    ["0438ba8aa0aabb134881b384a98f4ff30b078962dd80b566d2f582ecc1656a91",426],
    ["761ab5482ff0913f55e0b424f132c2ba36254a532efe1327252418fb0c6f7781",426],
    ["894ae5b58285eb015246a2f4f71d81a85fc40a09f33717e043ba79b815ac6762",426],
    ["8155d6198aeb1492d85e367eaf6f3b730653b5926cdc10f883eb9b1a3e0f793e",426],
    ["e7cda9575a5ce298ae26718835a149a8a214c905f01d636294787f6cd1587863",426],
    ["84eaa21a594b36dc95ab85756e711d99947c707c950def32f21c2a5c8ebd86c3",426],
    ["5620d2ba83df0503d201c285df6b8dec9954b990304e5bdf4cc7523beb387df3",426],
    ["a5a5be1758448379af0cb31e6bd000e69df722a20b0b289aea0a74dbbfc242b2",426],
    ["0ef5d9faa24d14a94cbbd4dc7a7282994bd4a5edbe400e3204011037c7f78a85",26],
    ["8164e38bbbc4e37a689dab487426117d983f5a4f47f85445264c79120060f05c",6681],
    ["ff3b40c24a77d139b95cb3581cc80ce2d5e24da996b4b719d6018eeb70a59970",6786],
    ["dc4bacd66a9cc784c6bd43d952a9f4c8bd691a960dd0ea1072f7465734af2d9a",1796],
    ["fcce3c52b15aa9c34ccf98c6dfc1c061cb0ba185aef811e747a6dace95490e71",3750],
    ["0e59b9bc289fbc5dafdc2f268e580030b3699314f5fc17f2056294715558a6f7",3425],
    ["c73f86e1eb23ee1d6f09c64740aa17e766bd47621a482bf74e1fffc15ee936c1",3495],
    ["3210f1bf354e90cbc2d67256682699070729bc79ea46fff3c6bfca29089fbd1e",3385],
    ["2162156d5076bb823cb1112d80b4907b6b4cd36fbf955b596954ec66779d93f8",36],
    ["d47627417c02f76615bd602bc182164b27b02b97ed5c7e893a97a766212298d3",36],
    ["14e872f10f7ecbbc9dd8e7c8f2a36c1b8c8f5dccde7c90179a09dc5d7c5e9d4a",4],
    ["617cf252009140d1af1bdce29f4aa435c819c7f8b0fc5f6e53ef4a9f7e20b573",6481],
    ["c25095db97d93c9d77d564293073cb32c75a38e9436841da28fa46a0099a5576",3987],
    ["80c436333d0c454ef55e96928922bd8d7656da59aec77a7cec292258d4221ebe",4],
    ["705d850a4e9dcbb3a4837da8f17e70c49ab7b66d774c90c74bd6ca2233286939",4707],
    ["8dd2147a6be5f0e383fc80f3a8801090a15eecfd5260de96d1e918df6cc8bd46",4020],
    ["faaa3bf4ca1e8276470fcddb557d2f5863aaf887296e38a43b5e6c559af1e149",4507],
    ["434bfe0a8d81d48f0d89dc38dc36442713d77b5de6463bcb8ab7683dfc674dbd",4507],
    ["0197f47c9dee8bbc632446a6c6c3f987a716b7dccfd81d5649cdf0676abaa2e3",4507]
  ]);
  const secondsByFile = new WeakMap();
  const nameKey = value => String(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
  const mentorKey = value => nameKey(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  async function indexFiles(files, getName) {
    if (!globalThis.crypto?.subtle) return;
    const encoder = new TextEncoder();
    await Promise.all(files.map(async file => {
      if (!file || typeof file !== 'object') return;
      const name = nameKey(getName(file));
      if (!name) return;
      const digest = await crypto.subtle.digest('SHA-256', encoder.encode(name));
      const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      if (durations.has(hash)) secondsByFile.set(file, durations.get(hash));
    }));
  }

  function sessionSeconds(files) {
    // Una bitácora cuenta una vez aunque tenga varias copias de su grabación.
    return files.reduce((maximum, file) => Math.max(maximum, secondsByFile.get(file) || 0), 0);
  }

  function summarize(sessions, filesForSession, mentorForSession, idForSession) {
    const mentors = new Map();
    const seen = new Set();
    for (const session of sessions) {
      const id = idForSession(session);
      if (id && seen.has(String(id))) continue;
      if (id) seen.add(String(id));
      const mentor = String(mentorForSession(session) || '').trim() || 'Sin mentor registrado';
      const key = mentorKey(mentor);
      const total = mentors.get(key) || { mentor, seconds: 0, matched: 0, total: 0 };
      const seconds = sessionSeconds(filesForSession(session));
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

  return { indexFiles, sessionSeconds, summarize, format, label };
})();

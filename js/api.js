/* API — 실제 백엔드(Apps Script) 또는 체험 모드(localStorage)로 같은 요청을 보냄 */
(function () {
  var cfg = window.APP_CONFIG || {};
  var qs = new URLSearchParams(window.__QS || location.search); // Apps Script 화면에서는 서버가 넣어 준 주소값
  var DEMO = !cfg.DISABLE_DEMO && (!cfg.SCRIPT_URL || qs.get('demo') === '1');
  var KEY = 'oreumSangdamDemo.v3';

  // ── 체험 모드 저장소 ──
  var db = null;
  function load() {
    if (db) return db;
    try { db = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { db = null; }
    if (!db) { db = seed(); save(); }
    return db;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { } }

  var LocalStore = {
    all: function (t) { return (load()[t] || []).map(function (r) { return Object.assign({}, r); }); },
    insert: function (t, o) { load(); (db[t] = db[t] || []).push(Object.assign({}, o)); save(); },
    update: function (t, k, v, patch) {
      load(); (db[t] || []).forEach(function (r) { if (r[k] === v) Object.keys(patch).forEach(function (p) { r[p] = String(patch[p] == null ? '' : patch[p]); }); }); save();
    },
    remove: function (t, k, v) {
      load(); db[t] = (db[t] || []).filter(function (r) { return !(typeof v === 'function' ? v(r) : r[k] === v); }); save();
    },
    now: function () { return new Date(); },
    adminPin: function () { return '0000'; },
    randomToken: function () { return Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12); },
    lock: function (fn) { return fn(); },
    send: function (msgs) { return msgs.map(function () { return { ok: true, dry: true }; }); },
    demo: true,
    formStatus: function () { return null; },
    ocr: function () {
      // 나이스 성적 화면 캡처를 읽었다고 가정한 예시 (실제로는 올린 사진을 읽음)
      var sub = function (n, raw, avg, rank) { return { subject: n, raw: raw, avg: avg, rank: rank, percentile: '' }; };
      return { note: '체험 모드 예시입니다. 실제로는 올린 사진을 읽어 채웁니다.', exams: [
        { kind: '내신', grade: '1', term: '1학기 종합', subjects: [sub('국어', '81', '63.5', '3'), sub('수학', '72', '58.1', '3'), sub('영어', '89', '66.0', '2'), sub('한국사', '90', '71.2', '2'), sub('통합사회', '85', '64.8', '2'), sub('통합과학', '77', '60.3', '3')] },
        { kind: '내신', grade: '1', term: '2학기 종합', subjects: [sub('국어', '86', '62.9', '2'), sub('수학', '74', '57.7', '3'), sub('영어', '91', '65.4', '2'), sub('한국사', '88', '70.1', '2'), sub('통합사회', '87', '63.0', '2'), sub('통합과학', '80', '59.6', '2')] }
      ] };
    },

    formResponse: function (st) {
      if (st.name !== '김오름') return { quick: [], deep: [] };
      return {
        quick: [['이름', '김오름'], ['학교', '산본고'], ['체감 난이도', '어려웠음'], ['가장 어려웠던 영역', '문법']],
        deep: [['타임스탬프', '2026-11-28 21:14'], ['이름', '김오름'], ['학교', '산본고'], ['이번 시험 점수', '84.5'], ['과목 평균', '68.2'],
          ['틀린 문항 1', '12번: 중세 국어 주격 조사 구분을 헷갈림'], ['틀린 문항 2', '27번: 서술형 조건(두 문장) 누락'],
          ['이번 시험에서 내가 스스로 부족하다고 느낀 점', '문법 개념 암기가 덜 되어 있었다'], ['현재 가장 고민하는 점', '모의고사 비문학 시간이 부족함'],
          ['목표로 하는 대학', '경희대 / 마지노선 아주대'], ['목표 국어 등급', '2등급']]
      };
    }
  };

  function seed() {
    var U = CORE.util, now = new Date();
    var day = function (n) { return U.ymd(new Date(now.getTime() + n * 86400000)); };
    var d = { students: [], slots: [], bookings: [], periods: [], scores: [], records: [], logs: [], settings: [] };
    d.settings.push({ key: 'siteUrl', value: location.origin + location.pathname.replace(/[^\/]*$/, '') });
    [['산본고', 0, 9], ['흥진고', 2, 10], ['군포고', 1, 8], ['용호고', 3, 11], ['수원외고', 4, 12], ['군포중앙고', 2, 9]].forEach(function (p, i) {
      d.periods.push({ id: 'p' + i, school: p[0], grade: '', start: day(p[1]), end: day(p[2]), note: '' });
    });
    var n = 0;
    for (var k = 0; k <= 9; k++) {
      var times = k % 2 ? ['15:00', '15:15', '15:30', '15:45', '16:00', '19:00', '19:15', '19:30'] : ['17:00', '17:15', '17:30', '17:45', '21:00', '21:15'];
      times.forEach(function (t) { d.slots.push({ id: 't' + (n++), date: day(k), time: t, minutes: '15', status: 'open', note: '' }); });
    }
    var st = function (id, school, grade, name, phone, parent, deep, pw) {
      return { id: id, school: school, grade: grade, name: name, phone: phone, parentPhone: parent, createdAt: U.stamp(now), updatedAt: U.stamp(now),
        quickSelf: deep ? 'Y' : '', deepSelf: deep ? 'Y' : '', agreeAt: '', deepAdmin: '', goalUnivs: '', marginUniv: '', majors: '', careerMemo: '', memo: '',
        source: '명단', pwSalt: pw ? 'demo' : '', pwHash: pw ? U.sha256('demo:' + pw) : '' };
    };
    // 김오름: 비밀번호 1234 로 바로 로그인 / 박명단: 명단만 있고 아직 비밀번호 없음(처음 입장 체험용)
    var a = st('s_demo1', '산본고', '2', '김오름', '01011112222', '01099998888', true, '1234');
    a.goalUnivs = '경희대, 중앙대'; a.marginUniv = '아주대'; a.majors = '미디어커뮤니케이션 / 국어국문'; a.careerMemo = 'PD에 관심';
    d.students.push(a, st('s_demo2', '흥진고', '1', '이산본', '01033334444', '01022223333', false, '1234'),
      st('s_demo3', '산본고', '2', '박명단', '01055556666', '01077778888', false, ''));
    d.examStats = [{ id: 'a1', school: '산본고', year: CORE.util.ymd(now).slice(0, 4) - (CORE.util.ymd(now).slice(5, 7) < '03' ? 1 : 0) + '', grade: '2', term: '2학기 기말', subject: '국어', avg: '64.2', source: '학생', by: '체험', updatedAt: U.stamp(now) }];
    var s3 = d.slots.filter(function (s) { return s.date === day(1); });
    d.bookings.push({ id: 'b1', studentId: 's_demo1', slotId: s3[1].id, date: s3[1].date, time: s3[1].time, status: 'booked', createdAt: U.stamp(now), updatedAt: U.stamp(now), changeCount: '0', note: '' });
    var s4 = d.slots.filter(function (s) { return s.date === day(2); });
    d.bookings.push({ id: 'b2', studentId: 's_demo2', slotId: s4[0].id, date: s4[0].date, time: s4[0].time, status: 'booked', createdAt: U.stamp(now), updatedAt: U.stamp(now), changeCount: '0', note: '' });
    var sc = function (kind, g, term, rows) {
      rows.forEach(function (r, i) {
        d.scores.push({ id: 'g' + d.scores.length, studentId: 's_demo1', examKey: kind + '|' + g + '|' + term, kind: kind, grade: g, term: term,
          subject: r[0], raw: r[1], rank: r[2], percentile: r[3] || '', avg: r[4] || '', note: '', createdAt: U.stamp(now) });
      });
    };
    // 중간·기말은 원점수만, 등급은 학기말(종합)에만
    sc('내신', '1', '1학기 중간', [['국어', '78', '', '', '65'], ['수학', '71', ''], ['영어', '88', '']]);
    sc('내신', '1', '1학기 기말', [['국어', '84', '', '', '63'], ['수학', '67', ''], ['영어', '90', '']]);
    sc('내신', '1', '1학기 종합', [['국어', '81', '3'], ['수학', '69', '3'], ['영어', '89', '2']]);
    sc('내신', '1', '2학기 중간', [['국어', '80', ''], ['수학', '75', ''], ['영어', '86', '']]);
    sc('내신', '1', '2학기 기말', [['국어', '88', ''], ['수학', '73', ''], ['영어', '91', '']]);
    sc('내신', '1', '2학기 종합', [['국어', '84', '2'], ['수학', '74', '3'], ['영어', '89', '2']]);
    sc('내신', '2', '1학기 중간', [['국어', '85', '', '', '66'], ['수학', '77', ''], ['영어', '89', '']]);
    sc('내신', '2', '1학기 기말', [['국어', '91', '', '', '70'], ['수학', '72', ''], ['영어', '87', '']]);
    sc('모의', '2', '3월', [['국어', '81', '3', '83'], ['수학', '72', '3', '79'], ['영어', '85', '2']]);
    sc('모의', '2', '6월', [['국어', '88', '2', '91'], ['수학', '76', '3', '82'], ['영어', '91', '1']]);
    sc('모의', '2', '9월', [['국어', '86', '2', '90'], ['수학', '80', '2', '88'], ['영어', '88', '2']]);
    return d;
  }

  function remote(action, params) {
    var body = new URLSearchParams();
    body.set('action', action); body.set('payload', JSON.stringify(params || {}));
    return fetch(cfg.SCRIPT_URL, { method: 'POST', body: body })
      .then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: '서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' }; });
  }

  window.API = {
    demo: DEMO,
    call: function (action, params) {
      var p = DEMO ? Promise.resolve(CORE.handle(LocalStore, action, JSON.parse(JSON.stringify(params || {}))))
        : remote(action, params);
      return p.then(function (res) {
        if (!res || !res.ok) { var e = new Error((res && res.error) || '요청 실패'); e.code = res && res.code; throw e; }
        return res.data;
      });
    },
    resetDemo: function () { try { localStorage.removeItem(KEY); } catch (e) { } db = null; }
  };
})();

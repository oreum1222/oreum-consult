/* ============================================================================
 * [오름] 내신 상담 예약 시스템 — 공용 로직 (core.js)
 * ----------------------------------------------------------------------------
 * 이 파일 하나가 두 곳에서 똑같이 돌아갑니다.
 *   ① 구글 Apps Script (시트 저장소)   : Apps Script 편집기에 'Core' 파일로 붙여넣기
 *   ② 브라우저 체험 모드 (localStorage) : site/js/api.js 가 불러 씀
 * 저장소(Store)만 바꿔 끼우므로, 체험 모드에서 확인한 동작이 실제 운영과 같습니다.
 *
 * Store 인터페이스 (어댑터가 구현)
 *   all(table) → [ {열:값,...} ]      insert(table, obj)
 *   update(table, key, val, patch)     remove(table, key, val)
 *   now() → Date                       adminPin() → string
 *   send(messages) → [{ok,error}]      formStatus(student) → {quick, deep} | null
 *   formResponse(student) → {quick:[[질문,답]], deep:[[질문,답]]} | null
 *   lock(fn)                           randomToken() → string
 * ==========================================================================*/

var CORE = (function () {
  'use strict';

  var TABLES = {
    students: ['id', 'school', 'grade', 'name', 'phone', 'parentPhone', 'createdAt', 'updatedAt',
      'quickSelf', 'deepSelf', 'agreeAt', 'deepAdmin', 'goalUnivs', 'marginUniv', 'majors', 'careerMemo', 'memo',
      'source', 'classes', 'pwHash', 'pwSalt', 'failCount', 'lockUntil', 'codeHash', 'codeExpires', 'codeTries', 'codeSentAt', 'nonsulIntent'],
    sessions: ['token', 'studentId', 'createdAt', 'lastAt'],
    slots: ['id', 'date', 'time', 'minutes', 'status', 'note'],
    bookings: ['id', 'studentId', 'slotId', 'date', 'time', 'status', 'createdAt', 'updatedAt', 'changeCount', 'note'],
    periods: ['id', 'school', 'grade', 'start', 'end', 'note'],
    scores: ['id', 'studentId', 'examKey', 'kind', 'year', 'grade', 'term', 'subject', 'raw', 'rank', 'percentile', 'avg', 'note', 'createdAt'],
    examStats: ['id', 'school', 'year', 'grade', 'term', 'subject', 'avg', 'source', 'by', 'updatedAt'],
    records: ['id', 'studentId', 'bookingId', 'title', 'position', 'trend', 'univReach', 'univFit', 'univSafe',
      'direction', 'opinion', 'recommend', 'token', 'createdAt', 'updatedAt', 'sentAt', 'reportDetails'],
    logs: ['ts', 'kind', 'studentId', 'name', 'to', 'text', 'result', 'error'],
    settings: ['key', 'value']
  };

  var DEFAULT_SETTINGS = {
    academyName: '[오름] 국어 학원',
    teacher: '은규T',
    examLabel: '2학기 기말고사',
    currentTerm: '2학기 기말',     // 이번 상담 대상 내신 시험 (성적 입력 필수 판정에 사용)
    requireCurrentScore: 'Y',      // Y 면 이번 시험 국어 원점수를 넣어야 예약 가능
    schoolYear: '',                // 비우면 자동 (3월 기준 학년도)
    rosterTeacher: '윤은규',       // 메이크에듀 명단에서 이 담임강사 학생만 가져옴 (비우면 전체)
    schools: '군포고,군포중앙고,산본고,수원외고,용호고,흥진고',
    quickFormUrl: 'https://forms.gle/Ai9zwpExErsJDUV46',
    deepFormUrl: 'https://forms.gle/U9HHWWsBxKnYJ4j26',
    siteUrl: '',
    slotMinutes: '15',
    bookCutoffMinutes: '60',
    changeCutoffHours: '3',
    simpleEntry: 'Y',            // Y 면 이름+전화번호로 바로 입장(인증·비밀번호 없음). 대신 학생 화면은 저장된 성적·목표를 다시 보여 주지 않음
    notifyMode: 'test',          // off | test | on
    notifyParentOnBook: 'N',     // Y 면 예약 확정 문자를 학부모에게도
    reminderHour: '9',
    quickResponseSheetId: '',
    deepResponseSheetId: '',
    noticeText: '심층 분석 설문을 제출하지 않으면 예약한 시간에 와도 상담을 진행할 수 없습니다. 상담 전날까지 꼭 제출해 주세요.',
    reportClosing: '방학 수업은 시간표가 확정되는 대로 학원에서 수강 신청 안내를 보내드릴 예정이니, 본 상담 내용을 참고하시어 공지 이후 신청해 주시면 됩니다.'
  };

  var TERMS = {
    // '종합' = 나이스 학기말 성적(중간·기말 합산)
    내신: ['1학기 중간', '1학기 기말', '1학기 종합', '2학기 중간', '2학기 기말', '2학기 종합'],
    모의: ['3월', '4월', '5월', '6월', '7월', '9월', '10월', '11월', '수능']
  };

  var S = null;           // 현재 저장소
  var _settings = null;   // 요청 단위 캐시

  // ───────────────────────── 공통 도구 ─────────────────────────
  function digits(s) { return String(s == null ? '' : s).replace(/[^0-9]/g, ''); }
  function normName(s) { return String(s == null ? '' : s).replace(/[\s\[\]()（）]/g, ''); }
  function normSchool(s) {
    return String(s == null ? '' : s).replace(/\s/g, '')
      .replace(/고등학교$/, '고').replace(/중학교$/, '중').replace(/여자고$/, '여고');
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function kst(d) { return new Date(d.getTime() + 9 * 3600 * 1000); }
  function ymd(d) { var k = kst(d); return k.getUTCFullYear() + '-' + pad(k.getUTCMonth() + 1) + '-' + pad(k.getUTCDate()); }
  function hm(d) { var k = kst(d); return pad(k.getUTCHours()) + ':' + pad(k.getUTCMinutes()); }
  function stamp(d) { return ymd(d) + ' ' + hm(d); }
  function slotStart(date, time) {
    var a = String(date).split('-'), b = String(time).split(':');
    return new Date(Date.UTC(+a[0], +a[1] - 1, +a[2], +b[0], +b[1]) - 9 * 3600 * 1000);
  }
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  function dateLabel(date) {
    var a = String(date).split('-');
    var w = new Date(Date.UTC(+a[0], +a[1] - 1, +a[2])).getUTCDay();
    return (+a[1]) + '월 ' + (+a[2]) + '일(' + WD[w] + ')';
  }
  function addMin(time, m) {
    var b = String(time).split(':'); var t = (+b[0]) * 60 + (+b[1]) + m;
    return pad(Math.floor(t / 60)) + ':' + pad(t % 60);
  }
  function uid(prefix) { return prefix + S.now().getTime().toString(36) + Math.random().toString(36).slice(2, 6); }
  function yes(v) { return v === true || v === 'Y' || v === 'y' || v === 'true' || v === '1' || v === 1; }
  function err(code, msg) { var e = new Error(msg || code); e.code = code; throw e; }

  function settings() {
    if (_settings) return _settings;
    var out = {}; Object.keys(DEFAULT_SETTINGS).forEach(function (k) { out[k] = DEFAULT_SETTINGS[k]; });
    S.all('settings').forEach(function (r) { if (r.key) out[r.key] = String(r.value == null ? '' : r.value); });
    _settings = out; return out;
  }
  function schoolList() { return settings().schools.split(',').map(function (s) { return s.trim(); }).filter(Boolean); }
  function setting(k) { return settings()[k]; }

  // ───────────────────────── 학생 ─────────────────────────
  function findStudent(name, phone) {
    var n = normName(name), p = digits(phone);
    return S.all('students').filter(function (s) { return normName(s.name) === n && digits(s.phone) === p; })[0] || null;
  }
  function studentById(id) { return S.all('students').filter(function (s) { return s.id === id; })[0] || null; }
  function auth(p) {
    var tok = String(p.token || '');
    var ses = tok ? S.all('sessions').filter(function (x) { return x.token === tok; })[0] : null;
    var st = ses ? studentById(ses.studentId) : null;
    if (!st) err('AUTH', '다시 로그인해 주세요.');
    var now = S.now().getTime(), created = sessionTime(ses.createdAt), last = sessionTime(ses.lastAt || ses.createdAt);
    if (!isFinite(created) || !isFinite(last) || created > now + 60000 || last > now + 60000 ||
        now - created > 7 * 86400000 || now - last > 86400000 || (!yes(setting('simpleEntry')) && tok.indexOf('v.') !== 0)) {
      S.remove('sessions', 'token', tok);
      err('AUTH', '로그인 시간이 지났습니다. 다시 입장해 주세요.');
    }
    st.__inputOnly = tok.indexOf('v.') !== 0;
    var usedAt = stamp(S.now());
    if (ses.lastAt !== usedAt) S.update('sessions', 'token', tok, { lastAt: usedAt });
    return st;
  }
  function sessionTime(value) {
    var text = String(value || '');
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(text)) text = text.replace(' ', 'T') + ':00+09:00';
    else if (!/^\d{4}-\d{2}-\d{2}T/.test(text)) return NaN;
    return Date.parse(text);
  }

  // ── 비밀번호 해시 (SHA-256, 순수 JS: Apps Script와 브라우저 양쪽에서 동일) ──
  function rotr(v, a) { return (v >>> a) | (v << (32 - a)); }
  function sha256(str) {
    var msg = unescape(encodeURIComponent(String(str))), i, j, K = [], H = [];
    var isP = function (n) { for (var f = 2; f * f <= n; f++) if (n % f === 0) return false; return true; };
    var frac = function (x) { return ((x - Math.floor(x)) * 4294967296) | 0; };
    for (var c = 2, n = 0; n < 64; c++) if (isP(c)) { if (n < 8) H[n] = frac(Math.pow(c, 1 / 2)); K[n++] = frac(Math.pow(c, 1 / 3)); }
    var words = [], bits = msg.length * 8;
    msg += '\x80'; while (msg.length % 64 - 56) msg += '\x00';
    for (i = 0; i < msg.length; i++) { j = msg.charCodeAt(i); words[i >> 2] |= j << ((3 - i) % 4) * 8; }
    words[words.length] = (bits / 4294967296) | 0; words[words.length] = bits;
    for (j = 0; j < words.length;) {
      var w = words.slice(j, j += 16), old = H.slice(0);
      for (i = 0; i < 64; i++) {
        var w15 = w[i - 15], w2 = w[i - 2], a = H[0], e = H[4];
        var t1 = H[7] + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & H[5]) ^ ((~e) & H[6])) + K[i] +
          (w[i] = (i < 16) ? w[i] : (w[i - 16] + (rotr(w15, 7) ^ rotr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rotr(w2, 17) ^ rotr(w2, 19) ^ (w2 >>> 10))) | 0);
        var t2 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & H[1]) ^ (a & H[2]) ^ (H[1] & H[2]));
        H = [(t1 + t2) | 0].concat(H); H[4] = (H[4] + t1) | 0; H.pop();
      }
      for (i = 0; i < 8; i++) H[i] = (H[i] + old[i]) | 0;
    }
    var hex = '';
    for (i = 0; i < 8; i++) for (j = 3; j + 1; j--) { var b = (H[i] >> (j * 8)) & 255; hex += (b < 16 ? '0' : '') + b.toString(16); }
    return hex;
  }
  function pwHash(salt, pw) { return sha256(salt + ':' + pw); }

  function schoolYear() {
    var y = parseInt(setting('schoolYear'), 10); if (y) return y;
    var k = kst(S.now()); return k.getUTCMonth() + 1 >= 3 ? k.getUTCFullYear() : k.getUTCFullYear() - 1;
  }
  // 학생의 '현재 학년'과 시험 학년으로 그 시험의 학년도를 계산
  function examYear(st, examGrade) { return String(schoolYear() - ((+st.grade || 0) - (+examGrade || 0))); }
  function currentExamKey(st) { return '내신|' + st.grade + '|' + setting('currentTerm'); }

  function periodFor(school, grade) {
    var ns = normSchool(school), g = String(grade || '');
    var list = S.all('periods').filter(function (r) { return normSchool(r.school) === ns; });
    return list.filter(function (r) { return String(r.grade) === g; })[0] ||
      list.filter(function (r) { return !r.grade || r.grade === '전체'; })[0] || null;
  }

  function activeBooking(studentId) {
    return S.all('bookings').filter(function (b) { return b.studentId === studentId && (b.status === 'booked'); })
      .sort(function (a, b) { return a.date + a.time < b.date + b.time ? -1 : 1; })[0] || null;
  }
  function takenSlotIds() {
    var t = {}; S.all('bookings').forEach(function (b) { if (b.status === 'booked' || b.status === 'done') t[b.slotId] = b.studentId; });
    return t;
  }

  function checksOf(st) {
    var ext = null;
    try { ext = S.formStatus ? S.formStatus(st) : null; } catch (e) { ext = null; }
    var c = {
      quickSelf: yes(st.quickSelf), deepSelf: yes(st.deepSelf), agreed: !!st.agreeAt,
      quickVerified: ext ? !!ext.quick : null, deepVerified: ext ? !!ext.deep : null,
      deepAdmin: yes(st.deepAdmin)
    };
    // 상담 가능 판정: 선생님 확인 > 응답시트 자동확인 > 학생 체크
    c.deepOk = c.deepAdmin || c.deepVerified === true || (c.deepVerified === null && c.deepSelf);
    c.quickOk = c.quickVerified === true || (c.quickVerified === null && c.quickSelf);
    // 이번 시험 성적: 사이트에 국어 원점수가 들어와 있으면 입력 완료로 봄
    var key = currentExamKey(st);
    c.scoreNeeded = yes(setting('requireCurrentScore'));
    c.scoreOk = S.all('scores').some(function (r) { return r.studentId === st.id && r.examKey === key && r.subject === '국어' && String(r.raw).trim() !== ''; });
    return c;
  }

  function publicStudent(st) {
    return {
      id: st.id, school: st.school, grade: st.grade, name: st.name, phone: st.phone, parentPhone: st.parentPhone,
      goalUnivs: st.goalUnivs, marginUniv: st.marginUniv, majors: st.majors, careerMemo: st.careerMemo, nonsulIntent: st.nonsulIntent || ''
    };
  }

  // 같은 학교·학년도·학년·시험·과목의 공유 평균
  function statKey(school, year, grade, term, subject) { return [normSchool(school), year, grade, term, String(subject).trim()].join('|'); }
  function statMap() {
    var m = {}; S.all('examStats').forEach(function (r) { m[statKey(r.school, r.year, r.grade, r.term, r.subject)] = r; }); return m;
  }
  function scoresOf(st) {
    var m = statMap();
    return S.all('scores').filter(function (r) { return r.studentId === st.id; }).map(function (r) {
      if (!r.year) r.year = examYear(st, r.grade);
      if (r.kind === '내신' && String(r.avg || '').trim() === '') {
        var s = m[statKey(st.school, r.year, r.grade, r.term, r.subject)];
        if (s && s.avg !== '') { r.avg = s.avg; r.avgShared = 'Y'; }
      }
      return r;
    });
  }
  // 학기말 등급이 이미 나왔어야 하는데 사이트에 없는 학기 (예: ['1학년 1학기', '2학년 1학기'])
  function missingSemesters(st) {
    var g = +st.grade || 0, m = /([12])학기/.exec(setting('currentTerm') || ''), cur = m ? +m[1] : 1;
    var rows = S.all('scores').filter(function (r) { return r.studentId === st.id && r.kind === '내신' && String(r.rank).trim() !== ''; });
    var out = [];
    for (var y = 1; y <= g; y++) for (var t = 1; t <= 2; t++) {
      if (y === g && t >= cur) continue;
      var ok = rows.some(function (r) { return String(r.grade) === String(y) && (r.term === t + '학기 종합' || r.term === t + '학기 기말'); });
      if (!ok) out.push(y + '학년 ' + t + '학기');
    }
    return out;
  }
  function statsForSchool(st) {
    var ns = normSchool(st.school);
    return S.all('examStats').filter(function (r) { return normSchool(r.school) === ns; })
      .map(function (r) { return { year: r.year, grade: r.grade, term: r.term, subject: r.subject, avg: r.avg }; });
  }

  // full: 선생님 화면용(간편 입장이어도 전부)
  function studentView(st, full) {
    if (!full && (st.__inputOnly || yes(setting('simpleEntry')))) return simpleView(st);
    var b = activeBooking(st.id);
    var per = periodFor(st.school, st.grade);
    var recs = S.all('records').filter(function (r) { return r.studentId === st.id && r.sentAt; });
    return {
      student: publicStudent(st),
      checks: checksOf(st),
      booking: b ? bookingInfo(b) : null,
      period: per ? { start: per.start, end: per.end, note: per.note } : null,
      scores: scoresOf(st),
      stats: statsForSchool(st),
      missing: missingSemesters(st),
      current: { term: setting('currentTerm'), grade: st.grade, examKey: currentExamKey(st), year: String(schoolYear()) },
      reports: recs.map(function (r) { return { title: r.title, token: r.token, sentAt: r.sentAt }; })
    };
  }

  // 간편 입장용: 이름·학교·학년, 예약, 체크 상태와 '무엇을 입력했는지'만. 점수, 진학 목표 내용, 보고서는 보내지 않음
  function simpleView(st) {
    var b = activeBooking(st.id), per = periodFor(st.school, st.grade), seen = {}, entered = [];
    S.all('scores').forEach(function (r) {
      if (r.studentId !== st.id) return;
      var e = seen[r.examKey];
      if (!e) { e = seen[r.examKey] = { examKey: r.examKey, kind: r.kind, grade: r.grade, term: r.term, subjects: [] }; entered.push(e); }
      e.subjects.push(r.subject);
    });
    return {
      simple: true,
      student: { school: st.school, grade: st.grade, name: st.name },
      goalsSet: { goalUnivs: !!String(st.goalUnivs || '').trim(), marginUniv: !!String(st.marginUniv || '').trim(), majors: !!String(st.majors || '').trim(), careerMemo: !!String(st.careerMemo || '').trim(), nonsulIntent: !!String(st.nonsulIntent || '').trim() },
      checks: checksOf(st),
      booking: b ? bookingInfo(b) : null,
      period: per ? { start: per.start, end: per.end } : null,
      scores: [], entered: entered, stats: [],
      missing: missingSemesters(st),
      current: { term: setting('currentTerm'), grade: st.grade, examKey: currentExamKey(st), year: String(schoolYear()) },
      reports: []
    };
  }

  function bookingInfo(b) {
    var mins = +setting('slotMinutes') || 15;
    var start = slotStart(b.date, b.time);
    var lockAt = new Date(start.getTime() - (+setting('changeCutoffHours') || 0) * 3600 * 1000);
    return {
      id: b.id, slotId: b.slotId, date: b.date, time: b.time, end: addMin(b.time, mins),
      label: dateLabel(b.date) + ' ' + b.time, status: b.status,
      changeable: S.now() < lockAt, lockAt: stamp(lockAt), changeCount: +b.changeCount || 0
    };
  }

  // ───────────────────────── 알림 ─────────────────────────
  function shortDeep() { return setting('deepFormUrl'); }
  function publicSiteUrl() { return S.publicSiteUrl ? String(S.publicSiteUrl() || '') : (setting('siteUrl') || ''); }
  function siteLink() { return publicSiteUrl() || '(사이트 주소를 설정에 넣어 주세요)'; }

  function msgBook(st, b, kind) {
    var c = checksOf(st);
    var head = kind === 'change' ? '상담 시간 변경 완료' : '상담 예약 확정';
    var t = setting('academyName') + ' · ' + head + '\n\n' +
      st.name + ' 학생, 상담이 아래와 같이 ' + (kind === 'change' ? '변경' : '예약') + '되었습니다.\n' +
      '▶ 일시: ' + dateLabel(b.date) + ' ' + b.time + ' (' + (setting('slotMinutes') || 15) + '분)\n\n';
    if (c.deepOk) t += '심층 분석 제출이 확인되었습니다. 상담 때 만나요.\n';
    else t += '※ 상담 전까지 심층 분석 설문을 꼭 제출해 주세요.\n' + setting('noticeText') + '\n▶ 심층 분석: ' + shortDeep() + '\n';
    t += '▶ 예약 확인·변경: ' + siteLink();
    return t;
  }
  function msgCancel(st, b) {
    return setting('academyName') + ' · 상담 예약 취소\n\n' + st.name + ' 학생의 ' + dateLabel(b.date) + ' ' + b.time +
      ' 상담 예약이 취소되었습니다.\n다시 예약하려면 아래 주소로 들어와 주세요.\n▶ ' + siteLink();
  }
  function msgRemind(st, b) {
    var c = checksOf(st);
    var t = setting('academyName') + ' · 오늘 상담 안내\n\n' + st.name + ' 학생, 오늘 ' + b.time + '에 ' +
      setting('teacher') + ' 상담이 있습니다.\n\n';
    if (c.deepOk) t += '심층 분석 제출 확인 완료. 시간 맞춰 와 주세요.\n';
    else t += '※ 아직 심층 분석 제출이 확인되지 않았습니다.\n상담 시작 전까지 제출하지 않으면 상담을 진행할 수 없어요.\n▶ 심층 분석: ' + shortDeep() + '\n';
    t += '▶ 예약 확인·변경: ' + siteLink();
    return t;
  }
  function reportUrl(token) {
    var base = publicSiteUrl();
    // Apps Script가 화면까지 보여 주는 경우: …/exec?page=report&t=…
    if (/\/exec\/?$/.test(base)) return base.replace(/\/$/, '') + '?page=report&t=' + token;
    if (base &&!/\/$/.test(base)) base = base.replace(/index\.html$/, '').replace(/([^\/])$/, '$1/');
    return base + 'report.html?t=' + token;
  }
  function msgReport(st, rec) {
    return '안녕하세요, ' + setting('academyName').replace(/학원$/, '').trim() + ' ' + setting('teacher') + '입니다.\n\n' +
      st.name + ' 학생의 ' + (rec.title || '상담') + ' 결과 보고서를 보내드립니다.\n' +
      '현재 위치와 성적 추이, 지망 가능 대학, 앞으로의 공부 방향을 정리해 두었습니다.\n\n' +
      '▶ 상담 결과 보고서 보기: ' + reportUrl(rec.token) + '\n\n' +
      setting('reportClosing') + '\n\n' +
      '궁금하신 점은 언제든 편하게 연락 주세요.';
  }

  function msgUpdate(st, missing) {
    return setting('academyName') + ' · 성적 입력 안내\n\n' + st.name + ' 학생, 상담 사이트에 ' + (missing.length ? missing.join(', ') + ' 성적이 아직 없어요.' : '최근 성적을 업데이트해 주세요.') + '\n' +
      '학기말 성적(석차등급)은 성적이 확정된 뒤 직접 넣어야 그래프에 나타나요. 나이스 성적 화면을 캡처해 올리면 한 번에 들어갑니다.\n' +
      '▶ 성적 입력: ' + siteLink();
  }

  function notify(kind, st, to, text) {
    var mode = setting('notifyMode');
    var row = { ts: stamp(S.now()), kind: kind, studentId: st ? st.id : '', name: st ? st.name : '', to: digits(to), text: text, result: '', error: '' };
    if (!digits(to)) { row.result = '건너뜀'; row.error = '번호 없음'; S.insert('logs', row); return row; }
    if (mode === 'off') { row.result = '꺼짐'; S.insert('logs', row); return row; }
    if (mode !== 'on') { row.result = '테스트'; S.insert('logs', row); return row; }
    var r = { ok: false, error: '발송 기능 없음' };
    try { r = S.send([{ to: digits(to), text: text, kind: kind }])[0] || r; } catch (e) { r = { ok: false, error: String(e && e.message || e) }; }
    row.result = r.ok ? (r.dry ? '테스트' : '발송') : '실패'; row.error = r.error || '';
    S.insert('logs', row); return row;
  }

  // ───────────────────────── 학생 액션 ─────────────────────────
  var A = {};

  A.config = function () {
    var s = settings();
    // 학교 목록 = 설정의 학교 + 명단에 있는 학교 (명단에만 있는 학교 학생도 고를 수 있게)
    var schools = schoolList(), seen = {};
    schools.forEach(function (x) { seen[normSchool(x)] = 1; });
    S.all('students').forEach(function (st) {
      var k = normSchool(st.school);
      if (st.source === '명단' && k && !seen[k] && /고$/.test(k)) { seen[k] = 1; schools.push(k); }
    });
    return {
      academyName: s.academyName, teacher: s.teacher, examLabel: s.examLabel, schools: schools,
      quickFormUrl: s.quickFormUrl, deepFormUrl: s.deepFormUrl, noticeText: s.noticeText,
      slotMinutes: +s.slotMinutes || 15, changeCutoffHours: +s.changeCutoffHours || 0, terms: TERMS,
      currentTerm: s.currentTerm, requireCurrentScore: yes(s.requireCurrentScore), simpleEntry: yes(s.simpleEntry),
      periods: S.all('periods').map(function (r) { return { school: r.school, grade: r.grade, start: r.start, end: r.end }; })
    };
  };

  // ── 로그인 ──
  // 1) start : 학교·학년·이름·번호 → 비밀번호가 있으면 'password', 없으면(처음/분실) 문자 인증번호 발송 → 'code'
  // 2) verify: 인증번호 + 새 비밀번호 → 비밀번호 설정 후 로그인
  // 3) login : 비밀번호로 로그인 (5회 틀리면 10분 잠금)
  function basicInput(p) {
    var name = String(p.name || '').trim(), phone = digits(p.phone);
    if (typeof p.name !== 'string' || !name || name.length > 80) err('INPUT', '이름을 정확히 입력해 주세요.');
    if (phone.length < 10 || phone.length > 11 || phone.indexOf('01') !== 0) err('INPUT', '전화번호를 정확히 입력해 주세요. (예: 010-1234-5678)');
    return { name: name, phone: phone };
  }
  function maskName(n) { n = String(n); return n.length <= 1 ? n : n.charAt(0) + '*'.repeat(n.length - 2 > 0 ? n.length - 2 : 1) + (n.length > 2 ? n.charAt(n.length - 1) : ''); }

  A.start = function (p) {
    return S.lock(function () {
      var b = basicInput(p), now = stamp(S.now());
      var st = findStudent(b.name, b.phone);
      if (!st) {
        if (typeof p.school !== 'string' || !p.school.trim() || p.school.length > 80 || ['1', '2', '3'].indexOf(String(p.grade)) < 0) err('INPUT', '학교와 학년을 선택해 주세요.');
        st = {
          id: uid('s'), school: p.school, grade: String(p.grade), name: b.name, phone: b.phone, parentPhone: '',
          createdAt: now, updatedAt: now, source: '직접 등록'
        };
        S.insert('students', st); st = studentById(st.id);
      } else {
        if ((p.school && normSchool(p.school) !== normSchool(st.school)) || (p.grade && String(p.grade) !== String(st.grade)))
          err('INPUT', '등록된 학교와 학년을 확인해 주세요. 변경이 필요하면 선생님께 알려 주세요.');
      }
      var info = { name: st.name, school: st.school, grade: st.grade, onRoster: st.source === '명단' };
      // 간편 입장: 학생 화면이 저장된 정보를 보여 주지 않으므로 인증 없이 바로 들어감
      if (yes(setting('simpleEntry'))) { var v0 = studentView(st); v0.token = newSession(st); v0.step = 'in'; return v0; }
      if (st.pwHash && !yes(p.forgot)) { info.step = 'password'; return info; }
      // 인증번호 발송 (1분에 한 번)
      if (st.codeSentAt && S.now().getTime() - Date.parse(st.codeSentAt) < 60000)
        err('WAIT', '인증번호를 방금 보냈어요. 1분 뒤에 다시 받을 수 있어요.');
      var code = String(Math.floor(100000 + Math.random() * 900000));
      var salt = S.randomToken().slice(0, 8);
      S.update('students', 'id', st.id, {
        codeHash: salt + ':' + pwHash(salt, code), codeExpires: String(S.now().getTime() + 10 * 60000), codeTries: '0', codeSentAt: S.now().toISOString()
      });
      var text = setting('academyName') + ' 상담 예약 인증번호 [' + code + ']\n10분 안에 입력해 주세요. 본인이 요청하지 않았다면 무시하세요.';
      var row = sendAuth(st, text);
      info.step = 'code'; info.sentTo = digits(st.phone).replace(/^(\d{3})\d+(\d{4})$/, '$1-****-$2');
      if (row.result === '실패') err('SMS', '인증 문자를 보내지 못했어요. 선생님께 알려 주세요. (' + row.error + ')');
      if (S.demo) info.demoCode = code;
      return info;
    });
  };
  // 인증 문자는 발송 모드와 상관없이 키가 있으면 보냄 (로그인이 막히지 않도록)
  function sendAuth(st, text) {
    var row = { ts: stamp(S.now()), kind: 'auth', studentId: st.id, name: st.name, to: digits(st.phone), text: text, result: '', error: '' };
    var r;
    try { r = S.send([{ to: digits(st.phone), text: text, kind: 'auth' }])[0] || { ok: false, error: '발송 실패' }; }
    catch (e) { r = { ok: false, error: String(e && e.message || e) }; }
    row.result = r.ok ? (r.dry ? '테스트' : '발송') : '실패'; row.error = r.error || '';
    S.insert('logs', row); return row;
  }

  function newSession(st) {
    var tok = (yes(setting('simpleEntry')) ? 's.' : 'v.') + S.randomToken() + S.randomToken();
    var now = stamp(S.now());
    S.insert('sessions', { token: tok, studentId: st.id, createdAt: now, lastAt: now });
    // 학생당 세션은 최근 5개만 유지
    var mine = S.all('sessions').filter(function (x) { return x.studentId === st.id; });
    if (mine.length > 5) { var old = mine.slice(0, mine.length - 5).map(function (x) { return x.token; }); S.remove('sessions', 'token', function (x) { return old.indexOf(x.token) >= 0; }); }
    return tok;
  }

  A.verify = function (p) {
    return S.lock(function () {
      var b = basicInput(p), st = findStudent(b.name, b.phone);
      if (!st || !st.codeHash) err('CODE', '인증번호를 먼저 받아 주세요.');
      var tries = +st.codeTries || 0;
      if (tries >= 5) err('CODE', '인증번호를 5번 틀렸어요. 인증번호를 다시 받아 주세요.');
      if (S.now().getTime() > +st.codeExpires) err('CODE', '인증번호 시간이 지났어요. 다시 받아 주세요.');
      var parts = String(st.codeHash).split(':');
      if (pwHash(parts[0], digits(p.code)) !== parts[1]) {
        S.update('students', 'id', st.id, { codeTries: String(tries + 1) });
        err('CODE', '인증번호가 맞지 않아요. (' + (tries + 1) + '/5)');
      }
      var pw = String(p.password || '');
      if (pw.length < 4) err('INPUT', '비밀번호는 4자리 이상으로 정해 주세요.');
      if (pw === digits(st.phone).slice(-4)) err('INPUT', '전화번호 뒷자리는 친구들도 알 수 있어요. 다른 비밀번호로 정해 주세요.');
      var salt = S.randomToken().slice(0, 10);
      S.update('students', 'id', st.id, { pwSalt: salt, pwHash: pwHash(salt, pw), codeHash: '', codeExpires: '', codeTries: '', failCount: '0', lockUntil: '', updatedAt: stamp(S.now()) });
      S.remove('sessions', 'studentId', st.id);   // 비밀번호를 바꾸면 다른 기기 로그인 해제
      st = studentById(st.id);
      var v = studentView(st); v.token = newSession(st); return v;
    });
  };

  A.login = function (p) {
    return S.lock(function () {
      var b = basicInput(p), st = findStudent(b.name, b.phone);
      if (!st || !st.pwHash) err('AUTH', '처음이면 인증번호부터 받아 주세요.');
      if (st.lockUntil && S.now().getTime() < +st.lockUntil) err('LOCK', '비밀번호를 여러 번 틀려서 잠시 잠겼어요. 10분 뒤에 다시 하거나, 비밀번호 찾기를 눌러 주세요.');
      if (pwHash(st.pwSalt, String(p.password || '')) !== st.pwHash) {
        var f = (+st.failCount || 0) + 1;
        S.update('students', 'id', st.id, { failCount: String(f), lockUntil: f >= 5 ? String(S.now().getTime() + 10 * 60000) : '' });
        err('PW', f >= 5 ? '5번 틀려서 10분 동안 잠겼어요.' : '비밀번호가 맞지 않아요. (' + f + '/5)');
      }
      S.update('students', 'id', st.id, { failCount: '0', lockUntil: '' });
      var v = studentView(st); v.token = newSession(st); return v;
    });
  };

  A.logout = function (p) { S.remove('sessions', 'token', String(p.token || '')); return { ok: true }; };

  A.me = function (p) { return studentView(auth(p)); };

  A.setChecks = function (p) {
    var st = auth(p), patch = { updatedAt: stamp(S.now()) };
    if (p.quick !== undefined) patch.quickSelf = yes(p.quick) ? 'Y' : '';
    if (p.deep !== undefined) patch.deepSelf = yes(p.deep) ? 'Y' : '';
    if (p.agree !== undefined) patch.agreeAt = yes(p.agree) ? stamp(S.now()) : '';
    S.update('students', 'id', st.id, patch);
    return studentView(studentById(st.id));
  };

  A.saveProfile = function (p) {
    var st = auth(p), patch = { updatedAt: stamp(S.now()) };
    var simple = yes(setting('simpleEntry'));
    if (p.nonsulIntent !== undefined) {
      if (typeof p.nonsulIntent !== 'string') err('INPUT', '논술 준비 의향을 보기에서 골라 주세요.');
      var intent = p.nonsulIntent.trim();
      if (['', '준비 중', '시작할 생각 있음', '없음', '미정'].indexOf(intent) < 0) err('INPUT', '논술 준비 의향을 보기에서 골라 주세요.');
      if (!(simple && intent === '')) patch.nonsulIntent = intent;
    }
    ['goalUnivs', 'marginUniv', 'majors', 'careerMemo'].forEach(function (k) { if (p[k] !== undefined && !(simple && String(p[k]).trim() === '')) patch[k] = String(p[k]).slice(0, 500); });
    S.update('students', 'id', st.id, patch);
    return studentView(studentById(st.id));
  };

  // 기간 메모의 인원 제한: "최대 14건: 2026-12-23, 2026-12-24" → 그 날짜들을 합쳐 이 학교·학년 예약을 14건까지만
  function capRule(per) {
    var m = /최대\s*(\d+)\s*건\s*[:：]\s*([0-9\-,\s]+)/.exec(per && per.note || '');
    if (!m) return null;
    var dates = m[2].split(/[,\s]+/).filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); });
    return dates.length ? { max: +m[1], dates: dates } : null;
  }
  // 이 학생 기준으로 제한 날짜가 꽉 찼는지 (본인이 이미 그 날짜들에 예약했으면 꽉 찬 것으로 보지 않음)
  function capFull(st, per) {
    var rule = capRule(per); if (!rule) return null;
    var ns = normSchool(st.school), g = String(st.grade || ''), inDates = {};
    rule.dates.forEach(function (d) { inDates[d] = 1; });
    var mine = false, n = 0;
    S.all('bookings').forEach(function (b) {
      if (!(b.status === 'booked' || b.status === 'done') || !inDates[b.date]) return;
      if (b.studentId === st.id) { mine = true; return; }
      var o = studentById(b.studentId);
      if (o && normSchool(o.school) === ns && String(o.grade || '') === g) n++;
    });
    return (!mine && n >= rule.max) ? inDates : null;
  }

  // 학생 화면: 기간 안의 칸을 모두 보여 주되, 예약됐거나 닫힌 칸은 이유 없이 '마감'으로
  function slotsFor(st, includeOwn) {
    var per = periodFor(st.school, st.grade);
    if (!per) return { period: null, days: [] };
    var now = S.now(), cutoff = (+setting('bookCutoffMinutes') || 0) * 60000;
    var taken = takenSlotIds();
    var own = activeBooking(st.id);
    var capped = capFull(st, per) || {};
    var list = S.all('slots').filter(function (s) {
      if (s.date < per.start || s.date > per.end) return false;
      return slotStart(s.date, s.time).getTime() - cutoff > now.getTime();
    }).sort(function (a, b) { return a.date + a.time < b.date + b.time ? -1 : 1; });
    var days = [], map = {};
    list.forEach(function (s) {
      var mine = !!(own && own.slotId === s.id);
      var full = !mine && (s.status === 'closed' || !!taken[s.id] || !!capped[s.date]);
      if (!map[s.date]) { map[s.date] = { date: s.date, label: dateLabel(s.date), slots: [], open: 0 }; days.push(map[s.date]); }
      map[s.date].slots.push({ id: s.id, time: s.time, mine: mine, full: full });
      if (!full && !mine) map[s.date].open++;
    });
    return { period: { start: per.start, end: per.end }, days: days };
  }

  A.slots = function (p) { return slotsFor(auth(p)); };

  A.book = function (p) {
    return S.lock(function () {
      var st = auth(p);
      var c = checksOf(st);
      if (c.scoreNeeded && !c.scoreOk) err('NEED_SCORE', '이번 시험(' + setting('currentTerm') + ') 국어 점수를 먼저 입력해 주세요.');
      if (!c.deepOk && !c.agreed) err('NEED_AGREE', '심층 분석 미제출 안내에 동의해야 예약할 수 있습니다.');
      var slot = S.all('slots').filter(function (s) { return s.id === p.slotId; })[0];
      if (!slot || slot.status === 'closed') err('SLOT', '선택한 시간은 예약할 수 없습니다. 다른 시간을 골라 주세요.');
      var per = periodFor(st.school, st.grade);
      if (!per || slot.date < per.start || slot.date > per.end) err('SLOT', '우리 학교 상담 기간이 아닌 날짜입니다.');
      var taken = takenSlotIds();
      var old = activeBooking(st.id);
      if (old && old.slotId === slot.id) return studentView(st);
      if (taken[slot.id]) err('TAKEN', '방금 다른 학생이 예약한 시간입니다. 다른 시간을 골라 주세요.');
      var capped = capFull(st, per);
      if (capped && capped[slot.date] && !(old && capped[old.date])) err('TAKEN', '이 날짜는 예약이 마감되었습니다. 다른 날짜를 골라 주세요.');
      if (slotStart(slot.date, slot.time).getTime() - (+setting('bookCutoffMinutes') || 0) * 60000 <= S.now().getTime())
        err('SLOT', '예약 마감된 시간입니다.');
      var now = stamp(S.now()), kind = 'book', changeCount = 0;
      if (old) {
        if (!bookingInfo(old).changeable) err('LOCKED', '상담 ' + setting('changeCutoffHours') + '시간 전부터는 사이트에서 변경할 수 없습니다. 선생님께 직접 연락해 주세요.');
        S.update('bookings', 'id', old.id, { status: 'changed', updatedAt: now });
        kind = 'change'; changeCount = (+old.changeCount || 0) + 1;
      }
      var b = { id: uid('b'), studentId: st.id, slotId: slot.id, date: slot.date, time: slot.time, status: 'booked', createdAt: now, updatedAt: now, changeCount: changeCount, note: '' };
      S.insert('bookings', b);
      notify(kind, st, st.phone, msgBook(st, b, kind));
      if (yes(setting('notifyParentOnBook')) && st.parentPhone) notify(kind + '-학부모', st, st.parentPhone, msgBook(st, b, kind));
      return studentView(st);
    });
  };

  A.cancel = function (p) {
    return S.lock(function () {
      var st = auth(p), b = activeBooking(st.id);
      if (!b) err('NONE', '예약된 상담이 없습니다.');
      if (!bookingInfo(b).changeable) err('LOCKED', '상담 ' + setting('changeCutoffHours') + '시간 전부터는 취소할 수 없습니다. 선생님께 직접 연락해 주세요.');
      S.update('bookings', 'id', b.id, { status: 'cancelled', updatedAt: stamp(S.now()) });
      notify('cancel', st, st.phone, msgCancel(st, b));
      return studentView(st);
    });
  };

  function cleanScoreRows(st, p) {
    var kind = p.kind === '모의' ? '모의' : '내신';
    var grade = String(p.grade || st.grade || ''), term = String(p.term || '').trim();
    if (!term) err('INPUT', '시기(학기·고사 또는 모의고사 월)를 골라 주세요.');
    var examKey = kind + '|' + grade + '|' + term;
    var rows = (p.rows || []).filter(function (r) { return r && String(r.subject || '').trim() && ['raw', 'rank', 'percentile', 'avg'].some(function (k) { return r[k] != null && String(r[k]).trim() !== ''; }); });
    if (!rows.length) err('INPUT', '과목을 하나 이상 입력해 주세요.');
    return { examKey: examKey, kind: kind, grade: grade, term: term, rows: rows };
  }
  function saveScores(st, p, by) {
    var c = cleanScoreRows(st, p), now = stamp(S.now()), year = examYear(st, c.grade);
    var stats = statMap();
    S.remove('scores', 'examKey', function (r) { return r.studentId === st.id && r.examKey === c.examKey; });
    c.rows.forEach(function (r) {
      var subject = String(r.subject).trim().slice(0, 30);
      var avg = String(r.avg == null ? '' : r.avg).trim();
      var sk = statKey(st.school, year, c.grade, c.term, subject);
      // 과목 평균을 처음 넣은 값이 같은 학교·학년 전체에 공유됨 (뒤에 넣은 학생 값은 공유값을 덮지 않음, 선생님 값은 덮음)
      if (c.kind === '내신' && avg !== '') {
        if (!stats[sk]) {
          var row = { id: uid('a'), school: st.school, year: year, grade: c.grade, term: c.term, subject: subject, avg: avg, source: by === 'admin' ? '선생님' : '학생', by: st.name, updatedAt: now };
          S.insert('examStats', row); stats[sk] = row;
        } else if (by === 'admin' && stats[sk].avg !== avg) {
          S.update('examStats', 'id', stats[sk].id, { avg: avg, source: '선생님', by: st.name, updatedAt: now });
          stats[sk].avg = avg;
        }
        // 공유값과 같으면 개인 칸은 비워 둠 (공유값이 나중에 고쳐지면 따라가도록)
        if (stats[sk].avg === avg) avg = '';
      }
      S.insert('scores', {
        id: uid('g'), studentId: st.id, examKey: c.examKey, kind: c.kind, year: year, grade: c.grade, term: c.term,
        subject: subject, raw: String(r.raw == null ? '' : r.raw).trim(), rank: String(r.rank == null ? '' : r.rank).trim(),
        percentile: String(r.percentile == null ? '' : r.percentile).trim(), avg: avg, note: String(r.note || '').slice(0, 100), createdAt: now
      });
    });
  }
  A.saveExam = function (p) { var st = auth(p); saveScores(st, p); return studentView(st); };
  A.deleteExam = function (p) {
    var st = auth(p);
    if (yes(setting('simpleEntry'))) err('INPUT', '성적 삭제는 선생님께 말씀해 주세요. 다시 입력하면 새 값으로 바뀌어요.');
    S.remove('scores', 'examKey', function (r) { return r.studentId === st.id && r.examKey === p.examKey; });
    return studentView(st);
  };

  // ───────────────────────── 보고서(공개, 토큰) ─────────────────────────
  A.report = function (p) {
    var rec = S.all('records').filter(function (r) { return r.token && r.token === String(p.t || ''); })[0];
    if (!rec) err('NOREPORT', '보고서를 찾을 수 없습니다. 링크를 다시 확인해 주세요.');
    var st = studentById(rec.studentId);
    var s = settings();
    return {
      academyName: s.academyName, teacher: s.teacher, closing: s.reportClosing,
      student: { name: st.name, school: st.school, grade: st.grade, goalUnivs: st.goalUnivs, marginUniv: st.marginUniv, majors: st.majors },
      record: rec, scores: scoresOf(st)
    };
  };

  // ── 성적표 사진 → 성적 칸 채우기 (저장은 학생/선생님이 확인 후) ──
  function ocr(p) {
    if (!S.ocr) err('OCR', '사진 인식 기능이 연결되지 않았습니다.');
    var img = String(p.image || '');
    if (!img) err('INPUT', '사진을 골라 주세요.');
    if (img.length > 6000000) err('INPUT', '사진이 너무 커요. 다시 찍어 주세요.');
    var r = S.ocr(img, p.mediaType || 'image/jpeg');
    if (!r || r.error) err('OCR', (r && r.error) || '사진에서 성적을 읽지 못했어요.');
    return r;
  }
  A.ocrScores = function (p) { auth(p); return ocr(p); };

  // ───────────────────────── 관리자 액션 ─────────────────────────
  // 관리자 PIN: 5번 틀리면 15분 동안 맞는 PIN도 받지 않습니다(공개 주소에서 PIN을 계속 넣어 보는 것을 막음).
  var ADMIN_MAX_FAIL = 5, ADMIN_LOCK_MIN = 15;
  function sysGet(k) { var r = S.all('settings').filter(function (x) { return x.key === k; })[0]; return r ? String(r.value || '') : ''; }
  function sysSet(k, v) {
    if (S.all('settings').some(function (x) { return x.key === k; })) S.update('settings', 'key', k, { value: String(v) });
    else S.insert('settings', { key: k, value: String(v) });
  }
  function admin(p) {
    var pin = String(S.adminPin ? S.adminPin() : '');
    if (!pin) err('ADMIN', '관리자 PIN이 설정되지 않았습니다. (Apps Script 스크립트 속성 ADMIN_PIN)');
    var now = S.now().getTime(), until = +sysGet('_adminLockUntil') || 0;
    if (until > now) err('ADMIN', '관리자 PIN을 여러 번 틀려 잠겼습니다. ' + Math.ceil((until - now) / 60000) + '분 뒤에 다시 해 주세요.');
    var fails = +sysGet('_adminFail') || 0;
    if (String(p.pin || '') !== pin) {
      fails++;
      if (fails >= ADMIN_MAX_FAIL) { sysSet('_adminFail', 0); sysSet('_adminLockUntil', now + ADMIN_LOCK_MIN * 60000); err('ADMIN', '관리자 PIN을 ' + ADMIN_MAX_FAIL + '번 틀려 ' + ADMIN_LOCK_MIN + '분 동안 잠겼습니다.'); }
      sysSet('_adminFail', fails);
      err('ADMIN', '관리자 PIN이 맞지 않습니다. (' + fails + '/' + ADMIN_MAX_FAIL + '회)');
    }
    if (fails) sysSet('_adminFail', 0);
  }
  var X = {};

  X.adminAll = function (p) {
    admin(p);
    var students = S.all('students').map(function (st) {
      var o = publicStudent(st); o.checks = checksOf(st); o.memo = st.memo; o.createdAt = st.createdAt;
      o.source = st.source || ''; o.classes = st.classes || ''; o.hasPw = !!st.pwHash; o.missing = missingSemesters(st);
      var b = activeBooking(st.id); o.booking = b ? { id: b.id, date: b.date, time: b.time } : null;
      return o;
    });
    var s = settings(), shown = {};
    Object.keys(s).forEach(function (k) { if (k.charAt(0) !== '_') shown[k] = s[k]; });
    shown.siteUrl = publicSiteUrl();
    return {
      students: students,
      examStats: S.all('examStats'),
      schoolYear: String(schoolYear()),
      slots: S.all('slots'),
      bookings: S.all('bookings').filter(function (b) { return b.status === 'booked' || b.status === 'done' || b.status === 'noshow'; }),
      periods: S.all('periods'),
      records: S.all('records').map(function (r) { return { id: r.id, studentId: r.studentId, title: r.title, updatedAt: r.updatedAt, sentAt: r.sentAt, token: r.token }; }),
      logs: S.all('logs').slice(-300).reverse(),
      settings: shown, today: ymd(S.now()), now: stamp(S.now())
    };
  };

  X.adminSetPeriod = function (p) {
    admin(p);
    if (!p.school || !p.start || !p.end) err('INPUT', '학교, 시작일, 종료일을 모두 입력해 주세요.');
    if (p.start > p.end) err('INPUT', '시작일이 종료일보다 늦습니다.');
    var g = p.grade && p.grade !== '전체' ? String(p.grade) : '';
    var ex = S.all('periods').filter(function (r) { return normSchool(r.school) === normSchool(p.school) && String(r.grade || '') === g; })[0];
    if (ex) S.update('periods', 'id', ex.id, { start: p.start, end: p.end, note: p.note || '' });
    else S.insert('periods', { id: uid('p'), school: p.school, grade: g, start: p.start, end: p.end, note: p.note || '' });
    return X.adminAll(p);
  };
  X.adminDeletePeriod = function (p) { admin(p); S.remove('periods', 'id', p.id); return X.adminAll(p); };

  // ── 메이크에듀 명단 반입 ── rows: [{name, school, grade, phone, parentPhone}]
  function normGrade(g) { var m = /([1-3])/.exec(String(g || '')); return m ? m[1] : ''; }
  X.adminImportRoster = function (p) {
    admin(p);
    return S.lock(function () {
      var res = { added: 0, updated: 0, skipped: [], unchanged: 0 }, now = stamp(S.now());
      var all = S.all('students');
      (p.rows || []).forEach(function (r, i) {
        // 메이크에듀 표기: '홍길동(수외)'처럼 구분용 괄호 → 떼고, '[실험용]'처럼 통째 대괄호 → 테스트 원생이라 건너뜀
        var rawName = String(r.name || '').trim();
        if (/^\[.*\]$/.test(rawName)) { res.skipped.push(rawName + ': 테스트 원생'); return; }
        var name = rawName.replace(/[\(（][^\)）]*[\)）]/g, '').trim(), phone = digits(r.phone), school = normSchool(r.school), grade = normGrade(r.grade), parent = digits(r.parentPhone);
        if (!name) return;
        if (r.grade && !/^(고\s*)?[1-3](학년)?$/.test(String(r.grade).replace(/\s/g, ''))) { res.skipped.push(name + ': 학년 「' + r.grade + '」 (고등학생만 가져옴)'); return; }
        if (phone && (phone.length < 10 || phone.length > 11)) phone = '';
        if (!phone) { res.skipped.push(name + ': 학생 번호 없음'); return; }
        var nn = normName(name);
        var st = all.filter(function (s) { return normName(s.name) === nn && digits(s.phone) === phone; })[0] ||
          all.filter(function (s) { return normName(s.name) === nn && school && normSchool(s.school) === school && !s.pwHash; })[0];
        if (st) {
          var patch = {};
          if (school && normSchool(st.school) !== school) patch.school = school;
          if (grade && String(st.grade) !== grade) patch.grade = grade;
          if (parent && digits(st.parentPhone) !== parent) patch.parentPhone = parent;
          if (phone !== digits(st.phone) && !st.pwHash) patch.phone = phone;
          if (st.source !== '명단') patch.source = '명단';
          if (r.classes !== undefined && String(r.classes) !== String(st.classes || '')) patch.classes = String(r.classes);
          if (Object.keys(patch).length) { patch.updatedAt = now; S.update('students', 'id', st.id, patch); res.updated++; } else res.unchanged++;
        } else {
          var o = { id: uid('s') + i, school: school, grade: grade, name: name, phone: phone, parentPhone: parent, createdAt: now, updatedAt: now, source: '명단', classes: String(r.classes || '') };
          S.insert('students', o); all.push(o); res.added++;
        }
      });
      var out = X.adminAll(p); out.importResult = res; return out;
    });
  };

  X.adminResetPassword = function (p) {
    admin(p);
    S.update('students', 'id', p.studentId, { pwHash: '', pwSalt: '', failCount: '0', lockUntil: '', codeHash: '', codeSentAt: '' });
    S.remove('sessions', 'studentId', p.studentId);
    return X.adminStudent(p);
  };

  // ── 과목 평균(학교·학년 공유) ──
  X.adminSetStat = function (p) {
    admin(p);
    if (!p.school || !p.grade || !p.term || !p.subject) err('INPUT', '학교, 학년, 시험, 과목을 모두 골라 주세요.');
    var year = String(p.year || schoolYear()), now = stamp(S.now());
    var k = statKey(p.school, year, p.grade, p.term, p.subject), ex = statMap()[k];
    if (String(p.avg || '').trim() === '') { if (ex) S.remove('examStats', 'id', ex.id); }
    else if (ex) S.update('examStats', 'id', ex.id, { avg: String(p.avg).trim(), source: '선생님', by: '', updatedAt: now });
    else S.insert('examStats', { id: uid('a'), school: p.school, year: year, grade: String(p.grade), term: p.term, subject: String(p.subject).trim(), avg: String(p.avg).trim(), source: '선생님', by: '', updatedAt: now });
    return X.adminAll(p);
  };
  X.adminDeleteStat = function (p) { admin(p); S.remove('examStats', 'id', p.id); return X.adminAll(p); };

  X.adminOcr = function (p) { admin(p); return ocr(p); };

  // 학기말 성적 입력 안내 문자 (학교·학년으로 대상 좁히기, 기본은 빠진 학기가 있는 학생만)
  X.adminNotifyUpdate = function (p) {
    admin(p);
    var list = S.all('students').filter(function (st) {
      if (p.school && normSchool(st.school) !== normSchool(p.school)) return false;
      if (p.grade && String(st.grade) !== String(p.grade)) return false;
      if (p.ids && p.ids.length && p.ids.indexOf(st.id) < 0) return false;
      return true;
    });
    var res = [];
    list.forEach(function (st) {
      var miss = missingSemesters(st);
      if (!yes(p.all) && !miss.length) return;
      if (p.preview) { res.push({ name: st.name, missing: miss }); return; }
      res.push(notify('update', st, st.phone, msgUpdate(st, miss)));
    });
    if (p.preview) return { targets: res, sample: res.length ? msgUpdate(list.filter(function (x) { return x.name === res[0].name; })[0], res[0].missing) : '' };
    var out = X.adminAll(p); out.notified = res; return out;
  };

  X.adminAddSlots = function (p) {
    admin(p);
    var step = +p.step || +setting('slotMinutes') || 15;
    var dates = String(p.dates || '').split(/[,\s]+/).filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); });
    if (!dates.length) err('INPUT', '날짜를 골라 주세요.');
    var ranges = (p.ranges || [{ start: p.start, end: p.end }]).filter(function (r) { return r.start && r.end && r.start < r.end; });
    if (!ranges.length) err('INPUT', '시작·종료 시각을 확인해 주세요.');
    var exist = {}; S.all('slots').forEach(function (s) { exist[s.date + ' ' + s.time] = 1; });
    var added = 0;
    dates.forEach(function (d) {
      ranges.forEach(function (r) {
        for (var t = r.start; addMin(t, step) <= r.end; t = addMin(t, step)) {
          if (exist[d + ' ' + t]) continue;
          S.insert('slots', { id: uid('t') + added, date: d, time: t, minutes: step, status: 'open', note: '' });
          exist[d + ' ' + t] = 1; added++;
        }
      });
    });
    var out = X.adminAll(p); out.added = added; return out;
  };
  X.adminSlotStatus = function (p) {
    admin(p);
    (p.ids || [p.id]).forEach(function (id) { S.update('slots', 'id', id, { status: p.status === 'closed' ? 'closed' : 'open' }); });
    return X.adminAll(p);
  };
  X.adminDeleteSlots = function (p) {
    admin(p);
    var taken = takenSlotIds(), skipped = 0;
    (p.ids || [p.id]).forEach(function (id) { if (taken[id]) skipped++; else S.remove('slots', 'id', id); });
    var out = X.adminAll(p); out.skipped = skipped; return out;
  };

  X.adminBook = function (p) {
    admin(p);
    return S.lock(function () {
      var st = studentById(p.studentId); if (!st) err('INPUT', '학생을 찾을 수 없습니다.');
      var slot = S.all('slots').filter(function (s) { return s.id === p.slotId; })[0]; if (!slot) err('INPUT', '시간을 찾을 수 없습니다.');
      if (takenSlotIds()[slot.id]) err('TAKEN', '이미 예약된 시간입니다.');
      var old = activeBooking(st.id), now = stamp(S.now());
      if (old) S.update('bookings', 'id', old.id, { status: 'changed', updatedAt: now });
      var b = { id: uid('b'), studentId: st.id, slotId: slot.id, date: slot.date, time: slot.time, status: 'booked', createdAt: now, updatedAt: now, changeCount: old ? (+old.changeCount || 0) + 1 : 0, note: '선생님 배정' };
      S.insert('bookings', b);
      if (yes(p.notify)) notify(old ? 'change' : 'book', st, st.phone, msgBook(st, b, old ? 'change' : 'book'));
      return X.adminAll(p);
    });
  };
  X.adminBookingStatus = function (p) {
    admin(p);
    var b = S.all('bookings').filter(function (x) { return x.id === p.bookingId; })[0]; if (!b) err('INPUT', '예약을 찾을 수 없습니다.');
    var st = ['booked', 'done', 'noshow', 'cancelled'].indexOf(p.status) >= 0 ? p.status : 'booked';
    S.update('bookings', 'id', b.id, { status: st, updatedAt: stamp(S.now()) });
    if (st === 'cancelled' && yes(p.notify)) { var s = studentById(b.studentId); if (s) notify('cancel', s, s.phone, msgCancel(s, b)); }
    return X.adminAll(p);
  };

  X.adminStudentPatch = function (p) {
    admin(p);
    var patch = {};
    ['school', 'grade', 'name', 'phone', 'parentPhone', 'memo', 'goalUnivs', 'marginUniv', 'majors', 'careerMemo'].forEach(function (k) {
      if (p[k] !== undefined) patch[k] = (k === 'phone' || k === 'parentPhone') ? digits(p[k]) : String(p[k]);
    });
    if (p.deepAdmin !== undefined) patch.deepAdmin = yes(p.deepAdmin) ? 'Y' : '';
    patch.updatedAt = stamp(S.now());
    S.update('students', 'id', p.studentId, patch);
    return X.adminStudent(p);
  };

  X.adminDeleteStudent = function (p) {
    admin(p);
    S.remove('bookings', 'studentId', p.studentId);
    S.remove('scores', 'studentId', p.studentId);
    S.remove('records', 'studentId', p.studentId);
    S.remove('sessions', 'studentId', p.studentId);
    S.remove('students', 'id', p.studentId);
    return X.adminAll(p);
  };

  X.adminStudent = function (p) {
    admin(p);
    var st = studentById(p.studentId); if (!st) err('INPUT', '학생을 찾을 수 없습니다.');
    var v = studentView(st, true);
    v.student.memo = st.memo; v.student.classes = st.classes || ''; v.student.source = st.source || ''; v.student.hasPw = !!st.pwHash;
    v.student.locked = !!(st.lockUntil && S.now().getTime() < +st.lockUntil);
    v.history = S.all('bookings').filter(function (b) { return b.studentId === st.id; });
    v.records = S.all('records').filter(function (r) { return r.studentId === st.id; });
    var fr = null; try { fr = S.formResponse ? S.formResponse(st) : null; } catch (e) { fr = { error: String(e && e.message || e) }; }
    v.forms = fr;
    return v;
  };

  X.adminSaveExam = function (p) { admin(p); var st = studentById(p.studentId); saveScores(st, p, 'admin'); return X.adminStudent(p); };
  X.adminDeleteExam = function (p) {
    admin(p);
    S.remove('scores', 'examKey', function (r) { return r.studentId === p.studentId && r.examKey === p.examKey; });
    return X.adminStudent(p);
  };

  X.adminSaveRecord = function (p) {
    admin(p);
    var now = stamp(S.now()), F = ['title', 'position', 'trend', 'univReach', 'univFit', 'univSafe', 'direction', 'opinion', 'recommend', 'bookingId', 'reportDetails'];
    if (p.reportDetails !== undefined) {
      var detail;
      try { detail = JSON.parse(String(p.reportDetails || '{}')); } catch (_) { err('INPUT', '추가 보고서 내용을 읽을 수 없습니다.'); }
      if (!detail || Array.isArray(detail) || typeof detail !== 'object' || String(p.reportDetails).length > 48000) err('INPUT', '추가 보고서 내용 형식을 확인해 주세요.');
      Object.keys(detail).forEach(function (k) { if (typeof detail[k] !== 'string' || detail[k].length > 4000) err('INPUT', '보고서 항목은 4000자 이내의 글로 작성해 주세요.'); });
    }
    var patch = { updatedAt: now };
    F.forEach(function (k) { if (p[k] !== undefined) patch[k] = String(p[k]); });
    var id = p.recordId;
    if (id && S.all('records').some(function (r) { return r.id === id; })) S.update('records', 'id', id, patch);
    else {
      id = uid('r');
      var rec = { id: id, studentId: p.studentId, token: S.randomToken(), createdAt: now, sentAt: '' };
      F.forEach(function (k) { rec[k] = patch[k] || ''; }); rec.updatedAt = now;
      if (!rec.title) rec.title = setting('examLabel') + ' 상담';
      S.insert('records', rec);
    }
    var out = X.adminStudent(p); out.recordId = id; return out;
  };

  X.adminSendReport = function (p) {
    admin(p);
    var rec = S.all('records').filter(function (r) { return r.id === p.recordId; })[0]; if (!rec) err('INPUT', '먼저 상담 기록을 저장해 주세요.');
    var st = studentById(rec.studentId);
    var text = msgReport(st, rec);
    if (p.preview) { var o = X.adminStudent({ pin: p.pin, studentId: st.id }); o.preview = text; o.reportUrl = reportUrl(rec.token); return o; }
    if (p.expectedNotifyMode !== undefined && (['on', 'test', 'off'].indexOf(p.expectedNotifyMode) < 0 || p.expectedNotifyMode !== setting('notifyMode')))
      err('MODE_CHANGED', '문자 발송 모드가 바뀌었습니다. 새로 불러온 모드를 확인한 뒤 다시 진행해 주세요.');
    var targets = [];
    if (st.parentPhone) targets.push(['report', st.parentPhone]);
    if (yes(p.toStudent)) targets.push(['report-학생', st.phone]);
    if (!targets.length) err('INPUT', '학부모 연락처가 없습니다. 학생 정보에서 학부모 번호를 넣어 주세요.');
    var res = targets.map(function (t) { return notify(t[0], st, t[1], text); });
    if (res.some(function (r) { return r.result === '발송' || r.result === '테스트'; }))
      S.update('records', 'id', rec.id, { sentAt: stamp(S.now()) });
    var out = X.adminStudent({ pin: p.pin, studentId: st.id }); out.sendResults = res; return out;
  };

  X.adminRemind = function (p) {
    admin(p);
    var out = remindFor(p.date || ymd(S.now()));
    var all = X.adminAll(p); all.reminded = out; return all;
  };
  function remindFor(date) {
    var res = [];
    S.all('bookings').filter(function (b) { return b.status === 'booked' && b.date === date; }).forEach(function (b) {
      var st = studentById(b.studentId); if (!st) return;
      res.push(notify('remind', st, st.phone, msgRemind(st, b)));
    });
    return res;
  }

  X.adminSaveSettings = function (p) {
    admin(p);
    S.lock(function () {
      var before = yes(setting('simpleEntry')), vals = p.values || {};
      var have = {}; S.all('settings').forEach(function (r) { have[r.key] = 1; });
      Object.keys(vals).forEach(function (k) {
        if (!Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, k)) return;
        if (have[k]) S.update('settings', 'key', k, { value: String(vals[k]) });
        else S.insert('settings', { key: k, value: String(vals[k]) });
      });
      _settings = null;
      if (before !== yes(setting('simpleEntry'))) S.remove('sessions', 'token', function () { return true; });
    });
    return X.adminAll(p);
  };

  X.adminMessagePreview = function (p) {
    admin(p);
    var st = studentById(p.studentId); if (!st) err('INPUT', '학생을 찾을 수 없습니다.');
    var b = activeBooking(st.id);
    return { book: b ? msgBook(st, b, 'book') : '', remind: b ? msgRemind(st, b) : '' };
  };

  // ───────────────────────── 진입점 ─────────────────────────
  function handle(store, action, params) {
    S = store; _settings = null;
    var fn = Object.prototype.hasOwnProperty.call(A, action) ? A[action] : (Object.prototype.hasOwnProperty.call(X, action) ? X[action] : null);
    try {
      if (typeof fn !== 'function') err('ACTION', '알 수 없는 요청입니다.');
      if (params != null && Object.prototype.toString.call(params) !== '[object Object]') err('INPUT', '요청 자료 형식을 확인해 주세요.');
      return { ok: true, data: fn(params || {}) };
    } catch (e) {
      return { ok: false, code: e.code || 'ERROR', error: e.message || String(e) };
    }
  }
  function dailyReminder(store) { S = store; _settings = null; return remindFor(ymd(S.now())); }

  return {
    TABLES: TABLES, DEFAULT_SETTINGS: DEFAULT_SETTINGS, TERMS: TERMS,
    handle: handle, dailyReminder: dailyReminder,
    util: { digits: digits, normName: normName, normSchool: normSchool, ymd: ymd, hm: hm, stamp: stamp, dateLabel: dateLabel, addMin: addMin, slotStart: slotStart, sha256: sha256, normGrade: normGrade }
  };
})();

if (typeof module !== 'undefined') module.exports = CORE;

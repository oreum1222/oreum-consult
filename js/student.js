/* 학생 화면 */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = UI.esc, toast = UI.toast;
  var LS = 'oreumSangdamMe';
  var CFG = null, ME = null, SESSION = null, SLOTS = null, PICK = { day: null, slot: null }, TAB = 'book', CHANGING = false;
  var EXAM = null;   // 성적 입력 폼 상태
  var EPOCH = 0, OCR_JOB = 0;

  function discardLegacySession() { try { localStorage.removeItem(LS); } catch (e) { } }
  function saveSession(s) { discardLegacySession(); try { sessionStorage.setItem(LS, JSON.stringify({ token: s.token })); } catch (e) { } }
  function loadSession() { try { var s = JSON.parse(sessionStorage.getItem(LS) || 'null'); return s && typeof s.token === 'string' && s.token ? { token: s.token } : null; } catch (e) { return null; } }
  function clearSession() { discardLegacySession(); try { sessionStorage.removeItem(LS); } catch (e) { } }
  function staleSession() { var e = new Error('학생 화면에서 나갔습니다.'); e.code = 'STALE_SESSION'; return e; }
  function sessionContext() { return { epoch: EPOCH, token: SESSION && SESSION.token, studentId: ME && ME.student && ME.student.id }; }
  function activeSession(c) {
    return c.epoch === EPOCH && c.token && SESSION && c.token === SESSION.token &&
      (!c.studentId || ME && ME.student && c.studentId === ME.student.id);
  }
  function clearEntryFields() {
    document.querySelectorAll('#entry input').forEach(function (input) { input.value = ''; });
    $('inSchool').value = '';
    document.querySelectorAll('#inGrade button').forEach(function (b) { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); });
    ['pwWho', 'codeWho'].forEach(function (id) { $(id).textContent = ''; });
    ['nextBtn', 'loginBtn', 'verifyBtn'].forEach(function (id) { $(id).disabled = false; });
  }
  function clearPrivateState() {
    EPOCH++; OCR_JOB++;
    clearSession(); SESSION = null; ME = null; ENTRY = null; FORGOT = false;
    EXAM = null; OCR_RESULT = null; SLOTS = null; PICK = { day: null, slot: null }; CHANGING = false; TAB = 'book';
    clearEntryFields();
    ['bookedBox', 'tab-book', 'tab-scores', 'tab-goals', 'tab-reports'].forEach(function (id) { $(id).innerHTML = ''; });
    document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === 'book'); });
    ['book', 'scores', 'goals', 'reports'].forEach(function (k) { $('tab-' + k).classList.toggle('hidden', k !== 'book'); });
    $('tabReports').classList.add('hidden');
    if ($('toast')) { $('toast').textContent = ''; $('toast').className = ''; }
    showStep('step1'); showEntry();
  }

  function call(action, params) {
    var context = sessionContext();
    if (!activeSession(context)) return Promise.reject(staleSession());
    return API.call(action, Object.assign({ token: SESSION && SESSION.token }, params || {}))
      .then(function (v) {
        if (!activeSession(context) || context.studentId && v && v.student && v.student.id && context.studentId !== v.student.id) throw staleSession();
        return v;
      })
      .catch(function (e) {
        if (!activeSession(context) || e.code === 'STALE_SESSION') throw e;
        if (e.code === 'AUTH') clearPrivateState();
        toast(e.message, true); throw e;
      });
  }

  // ───────── 시작 ─────────
  function init() {
    discardLegacySession();
    if (API.demo) { $('demoBar').classList.remove('hidden'); $('demoReset').onclick = function () { API.resetDemo(); clearPrivateState(); location.reload(); }; }
    API.call('config').then(function (c) {
      CFG = c;
      $('brand').textContent = c.academyName;
      $('subTitle').textContent = c.examLabel + ' 상담 예약 · ' + c.teacher;
      if (c.simpleEntry) $('entryHelp').textContent = '학교, 학년, 이름, 내 전화번호를 넣으면 바로 들어가요. 입력한 성적과 진학 목표는 선생님만 봅니다.';
      $('inSchool').innerHTML = '<option value="">학교를 골라 주세요</option>' + c.schools.map(function (s) { return '<option>' + esc(s) + '</option>'; }).join('');
      SESSION = loadSession();
      if (SESSION && SESSION.token) {
        call('me').then(function (v) { ME = v; showMine(); }).catch(function () { });
      } else showEntry();
    }).catch(function (e) { toast(e.message, true); });

    document.querySelectorAll('#inGrade button').forEach(function (b) {
      b.onclick = function () { document.querySelectorAll('#inGrade button').forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); };
    });
    $('nextBtn').onclick = function () { start(false); };
    $('inPhone').addEventListener('keydown', function (e) { if (e.key === 'Enter') start(false); });
    $('loginBtn').onclick = login;
    $('inPw').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });
    $('forgotBtn').onclick = function () { if (confirm('내 번호로 인증번호를 보내서 비밀번호를 새로 정할까요?')) start(true); };
    $('resendBtn').onclick = function () { start(FORGOT); };
    $('verifyBtn').onclick = verify;
    $('pwBack').onclick = $('codeBack').onclick = backToEntry;
    $('logoutBtn').onclick = function () { var token = SESSION && SESSION.token; clearPrivateState(); if (token) API.call('logout', { token: token }).catch(function () { }); };
    document.querySelectorAll('#tabs button').forEach(function (b) { b.onclick = function () { setTab(b.dataset.tab); }; });
  }

  var ENTRY = null, FORGOT = false;
  function backToEntry() {
    EPOCH++; ENTRY = null; FORGOT = false;
    ['inPw', 'inCode', 'inNewPw', 'inNewPw2', 'pwWho', 'codeWho'].forEach(function (id) { var el = $(id); if (el.tagName === 'INPUT') el.value = ''; else el.textContent = ''; });
    ['nextBtn', 'loginBtn', 'verifyBtn'].forEach(function (id) { $(id).disabled = false; });
    showStep('step1');
  }
  function showStep(id) {
    ['step1', 'stepPw', 'stepCode'].forEach(function (k) { $(k).classList.toggle('hidden', k !== id); });
    $('entryFormTitle').textContent = { step1: '내 정보로 시작하기', stepPw: '비밀번호 확인', stepCode: '본인 확인' }[id];
  }
  function start(forgot) {
    var g = document.querySelector('#inGrade button.on');
    var p = { school: $('inSchool').value, grade: g ? g.dataset.v : '', name: $('inName').value.trim(), phone: $('inPhone').value, forgot: !!forgot };
    if (!p.school) return toast('학교를 골라 주세요.', true);
    if (!p.grade) return toast('학년을 골라 주세요.', true);
    var epoch = ++EPOCH;
    FORGOT = !!forgot; ENTRY = p;
    $('nextBtn').disabled = true;
    API.call('start', p).then(function (r) {
      if (epoch !== EPOCH) return;
      if (r.step === 'in') { enterWith(r, epoch); return; }
      var who = esc(r.school) + ' ' + esc(r.grade) + '학년 <b>' + esc(r.name) + '</b>';
      if (r.step === 'password') { $('pwWho').innerHTML = who + ' 학생, 비밀번호를 입력해 주세요.'; showStep('stepPw'); $('inPw').value = ''; $('inPw').focus(); }
      else {
        $('codeWho').innerHTML = who + ' 학생, ' + esc(r.sentTo) + '로 인증번호를 보냈어요.' + (forgot ? '<br>인증 후 새 비밀번호를 정해 주세요.' : '<br>처음 들어오는 거라 비밀번호를 정해야 해요.');
        showStep('stepCode'); $('inCode').value = ''; $('inCode').focus();
        if (r.demoCode) { $('inCode').value = r.demoCode; toast('체험 모드라 인증번호(' + r.demoCode + ')를 미리 채워 두었어요.'); }
      }
    }).catch(function (e) { if (epoch === EPOCH) toast(e.message, true); }).then(function () { if (epoch === EPOCH) $('nextBtn').disabled = false; });
  }
  function enterWith(v, epoch) {
    if (epoch !== EPOCH) return;
    clearPrivateState();
    SESSION = { token: v.token }; saveSession(SESSION); ME = v; showMine();
  }
  function login() {
    if (!ENTRY) return;
    var epoch = ++EPOCH;
    $('loginBtn').disabled = true;
    API.call('login', { name: ENTRY.name, phone: ENTRY.phone, password: $('inPw').value })
      .then(function (v) { enterWith(v, epoch); }).catch(function (e) { if (epoch === EPOCH) toast(e.message, true); }).then(function () { if (epoch === EPOCH) $('loginBtn').disabled = false; });
  }
  function verify() {
    if (!ENTRY) return;
    if ($('inNewPw').value !== $('inNewPw2').value) return toast('비밀번호 두 칸이 서로 달라요.', true);
    var epoch = ++EPOCH;
    $('verifyBtn').disabled = true;
    API.call('verify', { name: ENTRY.name, phone: ENTRY.phone, code: $('inCode').value, password: $('inNewPw').value })
      .then(function (v) { if (epoch !== EPOCH) return; enterWith(v, epoch); toast('비밀번호를 정했어요. 다음부터는 이 비밀번호로 들어오세요.'); })
      .catch(function (e) { if (epoch === EPOCH) toast(e.message, true); }).then(function () { if (epoch === EPOCH) $('verifyBtn').disabled = false; });
  }

  function showEntry() {
    document.body.classList.add('entry-open');
    $('entry').classList.remove('hidden'); $('mine').classList.add('hidden'); $('logoutBtn').classList.add('hidden');
  }
  function showMine() {
    document.body.classList.remove('entry-open');
    $('entry').classList.add('hidden'); $('mine').classList.remove('hidden'); $('logoutBtn').classList.remove('hidden');
    SLOTS = null; PICK = { day: null, slot: null }; CHANGING = false;
    renderAll();
    loadSlots();
  }
  function setTab(t) {
    TAB = t;
    document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === t); });
    ['book', 'scores', 'goals', 'reports'].forEach(function (k) { $('tab-' + k).classList.toggle('hidden', k !== t); });
    if (t === 'scores') renderScores();
  }

  function renderAll() {
    if (!SESSION || !ME) return;
    renderBooked(); renderBook(); renderGoals(); renderReports();
    if (TAB === 'scores') renderScores();
  }
  function refresh(v) { if (!SESSION || !ME || ME.student.id && v.student && v.student.id && ME.student.id !== v.student.id) return; ME = v; renderAll(); }

  // ───────── 예약 현황 ─────────
  function renderBooked() {
    var b = ME.booking, c = ME.checks, s = ME.student;
    if (!b) { $('bookedBox').innerHTML = ''; return; }
    var deep = c.deepOk
      ? '<span class="badge" style="background:rgba(255,255,255,.18);color:#fff">심층 분석 제출 확인</span>'
      : '<span class="badge red">심층 분석 미제출, 상담 전까지 꼭 제출</span>';
    $('bookedBox').innerHTML =
      '<div class="booked"><div class="k">' + esc(s.name) + ' 학생의 상담 예약</div>' +
      '<div class="v">' + esc(b.label) + ' ~ ' + esc(b.end) + '</div>' +
      '<div class="row">' + deep + '</div>' +
      '<div class="row" style="margin-top:12px">' +
      (b.changeable ? '<button class="btn sm" id="chgBtn">시간 변경</button><button class="btn sm" id="cancelBtn">예약 취소</button>'
        : '<span class="small" style="opacity:.85">상담 ' + CFG.changeCutoffHours + '시간 전이라 변경·취소는 선생님께 직접 연락해 주세요.</span>') +
      '</div>' +
      (b.changeable ? '<div class="small" style="opacity:.75;margin-top:6px">' + esc(b.lockAt) + '까지 변경할 수 있어요.</div>' : '') +
      '</div>';
    if ($('chgBtn')) $('chgBtn').onclick = function () { CHANGING = true; setTab('book'); renderBook(); var el = $('pickCard'); if (el) el.scrollIntoView({ behavior: 'smooth' }); };
    if ($('cancelBtn')) $('cancelBtn').onclick = function () {
      if (!confirm(b.label + ' 상담 예약을 취소할까요?')) return;
      call('cancel').then(function (v) { toast('예약을 취소했어요.'); refresh(v); loadSlots(); }).catch(function () { });
    };
  }

  // ───────── 상담 예약 탭 ─────────
  function docItem(key, title, desc, url, must) {
    var c = ME.checks;
    var self = key === 'deep' ? c.deepSelf : c.quickSelf;
    var verified = key === 'deep' ? (c.deepAdmin || c.deepVerified === true) : c.quickVerified === true;
    var badge = must ? '<span class="badge red">필수</span>' : '<span class="badge gray">선택</span>';
    var state = verified ? '<span class="badge">제출 확인됨</span>' : (self ? '<span class="badge blue">제출했다고 체크함</span>' : '');
    return '<div class="check-item' + (must ? ' must' : '') + '">' +
      '<div class="t">' + title + ' ' + badge + ' ' + state + '</div>' +
      '<div class="d">' + desc + '</div>' +
      '<div class="row" style="margin-bottom:10px"><a class="btn sm" href="' + esc(url) + '" target="_blank" rel="noopener">설문 열기 ↗</a></div>' +
      (verified ? '' :
        '<div class="toggle" data-k="' + key + '">' +
        '<button class="yes' + (self ? ' on' : '') + '" data-v="1">제출했어요</button>' +
        '<button class="no' + (!self ? ' on' : '') + '" data-v="0">아직 안 했어요</button></div>') +
      '</div>';
  }

  function renderBook() {
    var c = ME.checks, s = ME.student, per = ME.period;
    var html = scoreCard() + '<div class="card"><h2><span class="num">2</span>상담 전 제출 서류</h2>' +
      docItem('quick', '간이 분석', '시험 끝난 직후에 내는 짧은 설문이에요. 못 냈어도 상담은 받을 수 있어요.', CFG.quickFormUrl, false) +
      docItem('deep', '심층 분석', '틀린 문항 오답 분석과 대략적인 성적을 적는 설문이에요. 상담은 이 내용을 바탕으로 진행합니다.', CFG.deepFormUrl, true);
    if (!c.deepOk) {
      html += '<div class="note red"><b>심층 분석을 내지 않으면 상담을 못 해요.</b><br>' + esc(CFG.noticeText) + '</div>' +
        '<label class="agree"><input type="checkbox" id="agreeChk"' + (c.agreed ? ' checked' : '') + '> 상담 전까지 심층 분석을 반드시 제출하겠습니다. 제출하지 않으면 예약 시간에 와도 상담을 받을 수 없다는 것을 알고 있습니다.</label>';
    } else {
      html += '<div class="note ok">심층 분석 준비 완료. 이제 상담 시간을 골라 주세요.</div>';
    }
    html += '</div>';

    var ready = (c.deepOk || c.agreed) && (!c.scoreNeeded || c.scoreOk);
    var showPick = ready && (!ME.booking || CHANGING);
    html += '<div class="card" id="pickCard"><h2><span class="num">3</span>' + (ME.booking ? '상담 시간 변경' : '상담 시간 선택') + '</h2>';
    if (per) html += '<p class="small mut" style="margin:0 0 10px">' + esc(s.school) + ' ' + esc(s.grade) + '학년 상담 기간: <b>' + esc(CORE.util.dateLabel(per.start)) + ' ~ ' + esc(CORE.util.dateLabel(per.end)) + '</b> · 1회 ' + CFG.slotMinutes + '분</p>';
    if (!ready) html += '<div class="empty">' + (c.scoreNeeded && !c.scoreOk ? '1번에서 이번 시험 국어 점수를 넣고, ' : '') + '2번에서 심층 분석 제출 여부를 체크하면 시간을 고를 수 있어요.</div>';
    else if (ME.booking && !CHANGING) html += '<div class="empty">이미 예약했어요. 바꾸려면 위의 <b>시간 변경</b>을 눌러 주세요.</div>';
    else if (!per) html += '<div class="empty">아직 ' + esc(s.school) + ' 상담 기간이 열리지 않았어요.<br>시험 일정이 확정되면 열립니다.</div>';
    else html += '<div id="slotArea"><div class="empty">시간을 불러오는 중…</div></div>';
    html += '</div>';
    $('tab-book').innerHTML = html;

    document.querySelectorAll('#tab-book .toggle').forEach(function (t) {
      t.querySelectorAll('button').forEach(function (b) {
        b.onclick = function () {
          var o = {}; o[t.dataset.k] = b.dataset.v === '1';
          call('setChecks', o).then(refresh).catch(function () { });
        };
      });
    });
    if ($('agreeChk')) $('agreeChk').onchange = function () { call('setChecks', { agree: this.checked }).then(refresh).catch(function () { }); };
    if (showPick && per) renderSlots();
    bindScoreCard();
  }

  // ───────── 1. 이번 시험 점수 (예약 전 필수) ─────────
  var QUICK_SUBJ = ['국어', '수학', '영어', '한국사', '사회', '과학'];
  function scoreCard() {
    var c = ME.checks, cur = ME.current;
    var label = cur.grade + '학년 ' + cur.term + '고사';
    if (!c.scoreNeeded) return '';
    var rows = (ME.scores || []).filter(function (r) { return r.examKey === cur.examKey; });
    var h = '<div class="card"><h2><span class="num">1</span>이번 시험 점수 <span class="badge red">필수</span></h2>';
    if (c.scoreOk && ME.simple) {
      h += '<div class="note ok"><b>' + esc(label) + '</b> 입력 완료. 입력한 점수는 선생님만 봐요.</div>' +
        '<button class="btn sm" id="curRedo">잘못 넣었으면 다시 입력하기</button>';
    } else if (c.scoreOk) {
      h += '<div class="note ok"><b>' + esc(label) + '</b> 입력 완료 · ' + rows.map(function (r) { return esc(r.subject) + ' ' + esc(r.raw || '-'); }).join(' · ') + '</div>' +
        '<button class="btn sm" id="curEdit">고치기 · 등급과 평균 더 넣기</button>';
    } else {
      h += '<p class="small mut" style="margin:0 0 8px"><b>' + esc(label) + '</b> 원점수를 넣어 주세요. 국어는 꼭 넣어야 하고, 나머지 과목은 아는 것만 넣으면 돼요. 등급이나 과목 평균은 성적표가 나온 뒤 <b>성적 기록</b> 탭에서 더 넣을 수 있어요.</p>' +
        '<div class="times" style="grid-template-columns:repeat(auto-fill,minmax(100px,1fr))">' + QUICK_SUBJ.map(function (sub) {
          return '<label class="small" style="display:block"><b>' + sub + (sub === '국어' ? ' *' : '') + '</b><input type="number" inputmode="decimal" data-cur="' + sub + '" placeholder="원점수"></label>';
        }).join('') + '</div><div style="height:10px"></div><button class="btn pri block" id="curSave">점수 저장</button>';
    }
    return h + '</div>';
  }
  function bindScoreCard() {
    if ($('curRedo')) $('curRedo').onclick = function () {
      EXAM = newExam('내신'); EXAM.grade = ME.current.grade; EXAM.term = ME.current.term;
      setTab('scores'); var f = $('examForm'); if (f) f.scrollIntoView({ behavior: 'smooth' });
    };
    if ($('curEdit')) $('curEdit').onclick = function () {
      var e = UI.groupExams(ME.scores).filter(function (x) { return x.examKey === ME.current.examKey; })[0];
      if (e) EXAM = newExam(e.kind, e);
      setTab('scores'); var f = $('examForm'); if (f) f.scrollIntoView({ behavior: 'smooth' });
    };
    if ($('curSave')) $('curSave').onclick = function () {
      var rows = [];
      document.querySelectorAll('[data-cur]').forEach(function (i) { if (i.value.trim() !== '') rows.push({ subject: i.dataset.cur, raw: i.value.trim() }); });
      if (!rows.some(function (r) { return r.subject === '국어'; })) return toast('국어 원점수는 꼭 넣어 주세요.', true);
      call('saveExam', { kind: '내신', grade: ME.current.grade, term: ME.current.term, rows: rows }).then(function (v) { toast('점수를 저장했어요.'); refresh(v); }).catch(function () { });
    };
  }

  function loadSlots() {
    if (!SESSION || !ME) return;
    call('slots').then(function (r) { SLOTS = r; if ($('slotArea')) renderSlots(); }).catch(function () { });
  }

  function renderSlots() {
    var area = $('slotArea'); if (!area) return;
    if (!SLOTS) { area.innerHTML = '<div class="empty">시간을 불러오는 중…</div>'; return; }
    var days = SLOTS.days;
    if (!days.length) { area.innerHTML = '<div class="empty">지금 예약할 수 있는 시간이 없어요.<br>선생님이 시간을 더 열면 여기에 나타납니다.</div>'; return; }
    var openOf = function (d) { return d.open != null ? d.open : d.slots.length; };
    if (!PICK.day || !days.some(function (d) { return d.date === PICK.day; }))
      PICK.day = (days.filter(function (d) { return openOf(d) > 0; })[0] || days[0]).date;
    var day = days.filter(function (d) { return d.date === PICK.day; })[0];
    var h = '<div class="days">' + days.map(function (d) {
      var m = /(\d+)월 (\d+)일\((.)\)/.exec(d.label), n = openOf(d);
      return '<button data-d="' + d.date + '" class="' + (d.date === PICK.day ? 'on' : '') + (n ? '' : ' full') + '">' + m[1] + '/' + m[2] + '<b>' + m[3] + '</b><span class="small">' + (n ? n + '칸' : '마감') + '</span></button>';
    }).join('') + '</div>';
    h += '<div class="times">' + day.slots.map(function (s) {
      if (s.full) return '<button class="full" disabled>' + s.time + '<span>마감</span></button>';
      var cls = s.mine ? 'mine' : (PICK.slot === s.id ? 'sel' : '');
      return '<button data-s="' + s.id + '" class="' + cls + '"' + (s.mine ? ' disabled title="지금 예약된 시간"' : '') + '>' + s.time + '</button>';
    }).join('') + '</div>';
    var chosen = null; days.forEach(function (d) { d.slots.forEach(function (s) { if (s.id === PICK.slot) chosen = { d: d, s: s }; }); });
    h += '<div style="height:14px"></div>';
    h += chosen
      ? '<button class="btn pri block" id="bookBtn">' + esc(chosen.d.label) + ' ' + chosen.s.time + (ME.booking ? '으로 변경하기' : ' 예약하기') + '</button>'
      : '<button class="btn pri block" disabled>시간을 눌러 골라 주세요</button>';
    if (CHANGING) h += '<div style="height:8px"></div><button class="btn block" id="chgCancel">변경 그만두기</button>';
    area.innerHTML = h;
    area.querySelectorAll('.days button').forEach(function (b) { b.onclick = function () { PICK.day = b.dataset.d; renderSlots(); }; });
    area.querySelectorAll('.times button').forEach(function (b) { b.onclick = function () { PICK.slot = b.dataset.s; renderSlots(); }; });
    if ($('bookBtn')) $('bookBtn').onclick = function () {
      this.disabled = true;
      call('book', { slotId: PICK.slot }).then(function (v) {
        toast(ME.booking ? '상담 시간을 바꿨어요. 문자로도 안내돼요.' : '예약 완료! 문자로도 안내돼요.');
        CHANGING = false; PICK.slot = null; refresh(v); loadSlots(); window.scrollTo({ top: 0, behavior: 'smooth' });
      }).catch(function () { loadSlots(); });
    };
    if ($('chgCancel')) $('chgCancel').onclick = function () { CHANGING = false; PICK.slot = null; renderBook(); };
  }

  // ───────── 성적 기록 탭 ─────────
  var SUBJ = { 내신: ['국어', '수학', '영어', '한국사', '사회', '과학'], 모의: ['국어', '수학', '영어', '한국사', '탐구1', '탐구2'] };
  function newExam(kind, from) {
    var g = ME.student.grade || '1';
    if (from) return { kind: from.kind, grade: from.grade, term: from.term, rows: from.rows.map(function (r) { return { subject: r.subject, raw: r.raw, rank: r.rank, percentile: r.percentile, avg: r.avgShared ? '' : r.avg }; }), editing: true };
    return { kind: kind, grade: g, term: '', rows: SUBJ[kind].map(function (s) { return { subject: s, raw: '', rank: '', percentile: '', avg: '' }; }) };
  }

  function enteredLabel(e) { return (e.kind === '모의' ? '모의고사 ' : '내신 ') + e.grade + '학년 ' + e.term; }
  function renderScoresSimple() {
    var list = ME.entered || [];
    var h = '<div class="card"><h2>성적 입력</h2>' +
      '<p class="small mut" style="margin:0 0 6px">고1부터 고3까지 시험을 볼 때마다 넣어 두면 상담 때 선생님이 함께 봅니다. 입력한 점수는 선생님만 볼 수 있어서 여기에는 다시 나오지 않아요.</p>' +
      '<p class="small mut" style="margin:0 0 6px">수학, 탐구도 넣으면 진학 방향을 함께 봐 드려요.</p>' +
      missingNote() + '</div>';
    h += '<div class="card"><h2>사진으로 한 번에 넣기</h2>' +
      '<p class="small mut" style="margin:0 0 8px">학교 성적표, 모의고사 성적표, <b>나이스 성적 화면 캡처</b> 모두 됩니다. 읽은 숫자는 저장 전에 꼭 확인해 주세요.</p>' +
      '<label class="btn pri" style="cursor:pointer">사진 고르기<input type="file" accept="image/*" id="ocrFile" class="hidden"></label>' +
      '<div id="ocrBox" style="margin-top:10px"></div></div>';
    h += '<div class="card"><h2>입력한 시험</h2>' + (list.length
      ? '<div class="tbl-wrap"><table class="t"><tr><th>시험</th><th>넣은 과목</th></tr>' + list.map(function (e) {
          return '<tr><td style="white-space:nowrap"><span class="badge ' + (e.kind === '모의' ? 'blue' : '') + '">' + esc(e.kind) + '</span> ' + esc(e.grade + '학년 ' + e.term) + '</td><td class="small">' + e.subjects.map(esc).join(', ') + '</td></tr>';
        }).join('') + '</table></div><p class="small mut" style="margin:8px 0 0">잘못 넣었으면 아래에서 같은 시험을 다시 넣으면 새 값으로 바뀌어요.</p>'
      : '<div class="empty">아래에서 첫 시험 성적을 넣어 주세요.</div>') + '</div>';
    if (!EXAM) EXAM = newExam('내신');
    h += '<div class="card" id="examForm"><h2>시험 성적 넣기</h2>' + examFormHtml() + '</div>';
    $('tab-scores').innerHTML = h;
    if ($('goPhoto')) $('goPhoto').onclick = function () { $('ocrFile').closest('.card').scrollIntoView({ behavior: 'smooth' }); };
    bindExamForm();
    bindOcr();
  }

  function renderScores() {
    if (ME.simple) return renderScoresSimple();
    var sc = ME.scores || [];
    var nx = UI.groupExams(sc, '내신'), mo = UI.groupExams(sc, '모의');
    var h = '<div class="card"><h2>성적 추이</h2>' +
      '<p class="small mut" style="margin:0 0 6px">고1부터 고3까지 시험을 볼 때마다 여기에 쌓아 두면 상담 때 바로 함께 봅니다.</p>' +
      '<p class="small mut" style="margin:0 0 6px">수학, 탐구도 넣으면 진학 방향을 함께 봐 드려요.</p>' +
      missingNote() +
      '<p class="small mut" style="margin:0 0 6px">보고 싶은 과목을 눌러 여러 개를 함께 켤 수 있어요. 내신 등급은 학기말에 한 번 나오고, 시험별로는 원점수로 흐름을 봐요.</p>' +
      '<h3>내신 등급 (학기별)</h3><div id="tbNx"></div><h3>내신 원점수 (시험별)</h3><div id="tbNxRaw"></div><h3>모의고사 등급</h3><div id="tbMo"></div>' +
      '</div>';

    h += '<div class="card"><h2>사진으로 한 번에 넣기</h2>' +
      '<p class="small mut" style="margin:0 0 8px">학교 성적표, 모의고사 성적표, <b>나이스 성적 화면 캡처</b> 모두 됩니다. 나이스 캡처는 학년·학기별 성적이 한꺼번에 들어가요(시기는 “1학기 종합”처럼 표시). 읽은 숫자는 저장 전에 꼭 확인해 주세요.</p>' +
      '<label class="btn pri" style="cursor:pointer">사진 고르기<input type="file" accept="image/*" id="ocrFile" class="hidden"></label>' +
      '<div id="ocrBox" style="margin-top:10px"></div></div>';

    h += '<div class="card"><h2>입력한 시험</h2>';
    var all = nx.concat(mo);
    if (!all.length) h += '<div class="empty">아래에서 첫 시험 성적을 넣어 주세요.</div>';
    else h += '<div class="tbl-wrap"><table class="t"><tr><th>시험</th><th>과목별 (원점수 / 등급)</th><th></th></tr>' + all.map(function (e) {
      return '<tr><td style="white-space:nowrap"><span class="badge ' + (e.kind === '모의' ? 'blue' : '') + '">' + e.kind + '</span> ' + esc(e.label) + '</td><td class="small">' +
        e.rows.map(function (r) { return '<b>' + esc(r.subject) + '</b> ' + esc(r.raw || '-') + (r.rank ? ' / ' + esc(r.rank) + '등급' : ''); }).join(' · ') +
        '</td><td style="white-space:nowrap"><button class="btn sm" data-edit="' + esc(e.examKey) + '">고치기</button> <button class="btn sm red" data-del="' + esc(e.examKey) + '">삭제</button></td></tr>';
    }).join('') + '</table></div>';
    h += '</div>';

    if (!EXAM) EXAM = newExam('내신');
    h += '<div class="card" id="examForm"><h2>' + (EXAM.editing ? '시험 성적 고치기' : '시험 성적 추가') + '</h2>' + examFormHtml() + '</div>';
    $('tab-scores').innerHTML = h;

    UI.trendBlock('tbNx', sc, '내신', { mode: 'rank', emptyText: '아직 입력한 학기말 등급이 없어요. 학기말 성적표나 나이스 캡처로 넣어 주세요.' });
    UI.trendBlock('tbNxRaw', sc, '내신', { mode: 'raw', emptyText: '아직 입력한 시험 원점수가 없어요.' });
    if ($('goPhoto')) $('goPhoto').onclick = function () { $('ocrFile').closest('.card').scrollIntoView({ behavior: 'smooth' }); };
    UI.trendBlock('tbMo', sc, '모의', { emptyText: '아직 입력한 모의고사 성적이 없어요.' });
    $('tab-scores').querySelectorAll('[data-edit]').forEach(function (b) {
      b.onclick = function () { var e = all.filter(function (x) { return x.examKey === b.dataset.edit; })[0]; EXAM = newExam(e.kind, e); renderScores(); $('examForm').scrollIntoView({ behavior: 'smooth' }); };
    });
    $('tab-scores').querySelectorAll('[data-del]').forEach(function (b) {
      b.onclick = function () { if (!confirm('이 시험 성적을 지울까요?')) return; call('deleteExam', { examKey: b.dataset.del }).then(function (v) { refresh(v); toast('지웠어요.'); }).catch(function () { }); };
    });
    bindExamForm();
    bindOcr();
  }

  function missingNote() {
    var m = ME.missing || [];
    if (!m.length) return '';
    return '<div class="note amb"><b>아직 없는 학기말 성적:</b> ' + m.map(esc).join(', ') + '<br>학기말 성적표가 나오면 꼭 넣어 주세요. 나이스 성적 화면을 캡처해 올리면 여러 학기가 한 번에 들어가요. <button class="btn sm" id="goPhoto">사진으로 넣기</button></div>';
  }
  function sharedAvg(e, subject) {
    if (e.kind !== '내신' || !e.term) return '';
    var year = String((+ME.current.year) - ((+ME.student.grade || 0) - (+e.grade || 0)));
    var hit = (ME.stats || []).filter(function (x) { return x.year === year && String(x.grade) === String(e.grade) && x.term === e.term && x.subject === String(subject).trim(); })[0];
    return hit ? hit.avg : '';
  }
  function examFormHtml() {
    var e = EXAM, terms = CFG.terms[e.kind];
    var third = e.kind === '모의' ? '백분위' : '과목 평균';
    var showRank = !(e.kind === '내신' && /중간|기말/.test(e.term));
    var thirdKey = e.kind === '모의' ? 'percentile' : 'avg';
    return '<div class="seg" id="exKind"><button data-v="내신"' + (e.kind === '내신' ? ' class="on"' : '') + '>내신</button><button data-v="모의"' + (e.kind === '모의' ? ' class="on"' : '') + '>모의고사</button></div>' +
      '<div class="row" style="margin-top:10px"><div class="grow"><label class="f" style="margin-top:0">학년</label><select id="exGrade">' +
      ['1', '2', '3'].map(function (g) { return '<option value="' + g + '"' + (String(e.grade) === g ? ' selected' : '') + '>' + g + '학년</option>'; }).join('') + '</select></div>' +
      '<div class="grow"><label class="f" style="margin-top:0">시기</label><select id="exTerm"><option value="">골라 주세요</option>' +
      terms.map(function (t) { return '<option' + (e.term === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="tbl-wrap" style="margin-top:10px"><table class="t score-grid"><tr><th>과목</th><th>원점수</th>' + (showRank ? '<th>등급</th>' : '') + '<th>' + third + '</th></tr>' +
      e.rows.map(function (r, i) {
        return '<tr><td><input type="text" data-i="' + i + '" data-f="subject" value="' + esc(r.subject) + '"></td>' +
          '<td><input type="number" inputmode="decimal" data-i="' + i + '" data-f="raw" value="' + esc(r.raw) + '" placeholder="-"></td>' +
          (showRank ? '<td><input type="number" inputmode="numeric" min="1" max="9" data-i="' + i + '" data-f="rank" value="' + esc(r.rank) + '" placeholder="-"></td>' : '') +
          '<td><input type="number" inputmode="decimal" data-i="' + i + '" data-f="' + thirdKey + '" value="' + esc(r[thirdKey]) + '" placeholder="' + (sharedAvg(e, r.subject) ? '공유 ' + esc(sharedAvg(e, r.subject)) : '-') + '"></td></tr>';
      }).join('') + '</table></div>' +
      (!showRank ? '<p class="small mut" style="margin:6px 0 0">중간·기말고사는 등급이 따로 나오지 않아 원점수만 넣어요. 등급은 학기말에 <b>' + esc(e.term.replace(/중간|기말/, '종합')) + '</b>으로 넣어 주세요.</p>' : '') +
      (e.kind === '내신' ? '<p class="small mut" style="margin:6px 0 0">과목 평균은 같은 학교·학년 친구가 한 명만 넣어도 모두에게 자동으로 들어가요(흐린 「공유」 숫자). 비워 두면 공유 평균을 씁니다.</p>' : '') +
      '<div class="row" style="margin-top:8px"><button class="btn sm" id="exAddRow">+ 과목 추가</button><span class="small mut">비워 둔 과목은 저장되지 않아요.</span></div>' +
      '<div style="height:12px"></div><div class="row"><button class="btn pri grow" id="exSave">저장</button>' + (e.editing ? '<button class="btn" id="exNew">새로 입력</button>' : '') + '</div>';
  }
  function bindExamForm() {
    var root = $('examForm');
    root.querySelectorAll('#exKind button').forEach(function (b) { b.onclick = function () { EXAM = newExam(b.dataset.v); renderScores(); }; });
    $('exGrade').onchange = function () { EXAM.grade = this.value; };
    $('exTerm').onchange = function () { EXAM.term = this.value; renderScores(); };
    root.querySelectorAll('input[data-i]').forEach(function (inp) { inp.oninput = function () { EXAM.rows[+inp.dataset.i][inp.dataset.f] = inp.value; }; });
    $('exAddRow').onclick = function () { EXAM.rows.push({ subject: '', raw: '', rank: '', percentile: '', avg: '' }); renderScores(); };
    if ($('exNew')) $('exNew').onclick = function () { EXAM = newExam(EXAM.kind); renderScores(); };
    $('exSave').onclick = function () {
      call('saveExam', { kind: EXAM.kind, grade: EXAM.grade, term: EXAM.term, rows: EXAM.rows }).then(function (v) {
        toast('성적을 저장했어요.'); EXAM = newExam(EXAM.kind); refresh(v); renderScores();
      }).catch(function () { });
    };
  }

  var OCR_RESULT = null;
  function bindOcr() {
    $('ocrFile').onchange = function () {
      var f = this.files && this.files[0]; if (!f) return;
      var context = sessionContext(), job = ++OCR_JOB;
      $('ocrBox').innerHTML = '<div class="empty">사진을 읽는 중이에요. 10~30초쯤 걸려요…</div>';
      UI.readImage(f).then(function (img) { if (!activeSession(context) || job !== OCR_JOB) throw staleSession(); return call('ocrScores', { image: img.data, mediaType: img.mediaType }); })
        .then(function (r) { if (!activeSession(context) || job !== OCR_JOB) return; OCR_RESULT = r; showOcr(); $('ocrBox').scrollIntoView({ behavior: 'smooth' }); })
        .catch(function () { if (activeSession(context) && job === OCR_JOB && $('ocrBox')) $('ocrBox').innerHTML = ''; });
      this.value = '';
    };
    if (OCR_RESULT) showOcr();
  }
  function showOcr() {
    var context = sessionContext();
    if (!activeSession(context) || !OCR_RESULT) return;
    var have = ME.simple ? (ME.entered || []).map(function (e) { return e.examKey; }) : (ME.scores || []).map(function (r) { return r.examKey; });
    UI.ocrReview('ocrBox', OCR_RESULT, have, function (list) {
      if (!activeSession(context)) return Promise.reject(staleSession());
      return UI.saveSeq(list, function (e) { if (!activeSession(context)) return Promise.reject(staleSession()); return call('saveExam', e); }).then(function (v) { if (!activeSession(context)) return; OCR_RESULT = null; if (v) refresh(v); renderScores(); });
    }, function () { OCR_RESULT = null; });
  }

  // ───────── 진학 목표 탭 ─────────
  function nonsulSelect(value, placeholder) {
    return '<select id="gNonsul"><option value="">' + esc(placeholder) + '</option>' +
      ['준비 중', '시작할 생각 있음', '없음', '미정'].map(function (v) {
        return '<option value="' + esc(v) + '"' + (value === v ? ' selected' : '') + '>' + esc(v) + '</option>';
      }).join('') + '</select>';
  }
  function renderGoals() {
    if (ME.simple) return renderGoalsSimple();
    var s = ME.student;
    $('tab-goals').innerHTML = '<div class="card"><h2>진학 목표</h2>' +
      '<p class="small mut" style="margin:0">상담 때 이 내용을 보며 지망 가능 대학을 함께 짚어 봅니다. 언제든 고쳐도 돼요.</p>' +
      '<label class="f">희망 대학 (가고 싶은 순서대로)</label><textarea id="gUnivs" placeholder="예) 경희대, 중앙대, 건국대">' + esc(s.goalUnivs) + '</textarea>' +
      '<label class="f">마지노선 대학 (여기까지는 꼭 가고 싶다)</label><input type="text" id="gMargin" value="' + esc(s.marginUniv) + '" placeholder="예) 아주대">' +
      '<label class="f">희망 학과 · 계열</label><input type="text" id="gMajors" value="' + esc(s.majors) + '" placeholder="예) 미디어커뮤니케이션, 국어국문">' +
      '<label class="f">진로 메모 <span class="mut">(관심 분야, 고민 등 자유롭게)</span></label><textarea id="gCareer">' + esc(s.careerMemo) + '</textarea>' +
      '<label class="f" for="gNonsul">논술 준비 의향</label>' + nonsulSelect(s.nonsulIntent, '선택해 주세요') +
      '<div style="height:12px"></div><button class="btn pri block" id="gSave">저장</button></div>';
    $('gSave').onclick = function () {
      call('saveProfile', { goalUnivs: $('gUnivs').value, marginUniv: $('gMargin').value, majors: $('gMajors').value, careerMemo: $('gCareer').value, nonsulIntent: $('gNonsul').value })
        .then(function (v) { toast('저장했어요.'); refresh(v); }).catch(function () { });
    };
  }

  function renderGoalsSimple() {
    var g = ME.goalsSet || {};
    var tag = function (k) { return g[k] ? ' <span class="badge">입력함</span>' : ''; };
    var ph = function (k, ex) { return g[k] ? '입력했어요. 바꾸려면 새로 쓰세요' : ex; };
    $('tab-goals').innerHTML = '<div class="card"><h2>진학 목표</h2>' +
      '<p class="small mut" style="margin:0">상담 때 선생님이 이 내용을 보며 지망 가능 대학을 함께 짚어 봅니다. 적은 내용은 선생님만 볼 수 있어서 여기에는 다시 나오지 않아요. 바꾸고 싶은 칸만 새로 쓰면 되고, 비워 둔 칸은 그대로 남아요.</p>' +
      '<label class="f">희망 대학 (가고 싶은 순서대로)' + tag('goalUnivs') + '</label><textarea id="gUnivs" placeholder="' + esc(ph('goalUnivs', '예) 경희대, 중앙대, 건국대')) + '"></textarea>' +
      '<label class="f">마지노선 대학 (여기까지는 꼭 가고 싶다)' + tag('marginUniv') + '</label><input type="text" id="gMargin" placeholder="' + esc(ph('marginUniv', '예) 아주대')) + '">' +
      '<label class="f">희망 학과, 계열' + tag('majors') + '</label><input type="text" id="gMajors" placeholder="' + esc(ph('majors', '예) 미디어커뮤니케이션, 국어국문')) + '">' +
      '<label class="f">진로 메모 <span class="mut">(관심 분야, 고민 등 자유롭게)</span>' + tag('careerMemo') + '</label><textarea id="gCareer" placeholder="' + esc(ph('careerMemo', '')) + '"></textarea>' +
      '<label class="f" for="gNonsul">논술 준비 의향' + tag('nonsulIntent') + '</label>' + nonsulSelect('', g.nonsulIntent ? '입력했어요. 바꾸려면 새로 골라 주세요' : '선택해 주세요') +
      '<div style="height:12px"></div><button class="btn pri block" id="gSave">저장</button></div>';
    $('gSave').onclick = function () {
      var p = { goalUnivs: $('gUnivs').value, marginUniv: $('gMargin').value, majors: $('gMajors').value, careerMemo: $('gCareer').value, nonsulIntent: $('gNonsul').value };
      if (!Object.keys(p).some(function (k) { return p[k].trim(); })) return toast('새로 쓴 칸이 없어요.', true);
      call('saveProfile', p).then(function (v) { toast('저장했어요. 선생님께 전달됩니다.'); refresh(v); }).catch(function () { });
    };
  }

  function renderReports() {
    var r = ME.reports || [];
    $('tabReports').classList.toggle('hidden', !r.length);
    $('tab-reports').innerHTML = '<div class="card"><h2>상담 보고서</h2>' + (r.length ? r.map(function (x) {
      return '<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)"><b class="grow">' + esc(x.title) + '</b><span class="small mut">' + esc(x.sentAt) + '</span><a class="btn sm" href="report.html?t=' + esc(x.token) + '" target="_blank">보기</a></div>';
    }).join('') : '<div class="empty">아직 받은 보고서가 없어요.</div>') + '</div>';
  }

  init();
})();

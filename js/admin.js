/* 관리자 화면 */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = UI.esc, toast = UI.toast, U = CORE.util;
  var A_OCR = null;
  var PIN = '', D = null, TAB = 'sched', STU = null, REC_ID = null, AEXAM = null;
  var SESSION = 0;
  var F = { past: false, school: '', q: '' };
  var OPEN = { dates: [], ranges: [{ start: '16:00', end: '18:00' }], step: 15 };

  function call(action, params) {
    var session = SESSION;
    return API.call(action, Object.assign({ pin: PIN }, params || {})).then(function (v) {
      if (session !== SESSION) throw new Error('관리자 화면에서 나갔습니다.');
      return v;
    }).catch(function (e) {
      if (session !== SESSION) throw e;
      if (e.code === 'ADMIN') logout();
      toast(e.message, true);
      throw e;
    });
  }
  function setData(d) { D = d; renderAll(); return d; }

  function logout() {
    SESSION++;
    try { sessionStorage.removeItem('oreumSangdamPin'); } catch (e) { }
    PIN = ''; D = null; STU = null; REC_ID = null; AEXAM = null; A_OCR = null; TAB = 'sched';
    F = { past: false, school: '', q: '' };
    OPEN = { dates: [], ranges: [{ start: '16:00', end: '18:00' }], step: 15 };
    ['stats', 'nowLbl', 'notifyModeNotice'].forEach(function (id) { $(id).textContent = ''; });
    ['sched', 'open', 'period', 'students', 'stats', 'consult', 'logs', 'settings'].forEach(function (k) {
      $('tab-' + k).innerHTML = '';
      $('tab-' + k).classList.toggle('hidden', k !== 'sched');
    });
    document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === 'sched'); });
    document.querySelectorAll('.modal-bg').forEach(function (el) { el.remove(); });
    if ($('toast')) { $('toast').textContent = ''; $('toast').className = ''; }
    $('tabConsult').classList.add('hidden'); $('tabConsult').textContent = '상담 화면';
    $('reloadBtn').classList.add('hidden'); $('adminLogout').classList.add('hidden');
    $('app').classList.add('hidden'); $('gate').classList.remove('hidden');
    $('pinIn').value = ''; $('pinIn').focus();
  }

  function notifyMode() { return D && D.settings && D.settings.notifyMode || 'off'; }
  function renderNotifyMode() {
    var mode = notifyMode(), label, detail;
    if (mode === 'on') { label = '보고서 문자: 실제 발송'; detail = '발송 전 학부모 번호와 보고서 내용을 확인해 주세요.'; }
    else if (mode === 'test') { label = '보고서 문자: 테스트'; detail = '보고서 문자는 실제로 나가지 않고 테스트 기록만 남습니다.'; }
    else { label = '보고서 문자: 꺼짐'; detail = '이 화면에서 보고서 문자를 보낼 수 없습니다. 발송 문구를 복사해 전달할 수 있습니다.'; }
    $('notifyModeNotice').innerHTML = '<strong>' + label + '</strong><span>' + detail + '</span>';
    $('notifyModeNotice').setAttribute('data-mode', mode);
  }

  function init() {
    if (API.demo) { $('demoBar').classList.remove('hidden'); $('demoReset').onclick = function () { API.resetDemo(); location.reload(); }; }
    try { PIN = sessionStorage.getItem('oreumSangdamPin') || ''; } catch (e) { }
    $('pinBtn').onclick = login;
    $('adminLogout').onclick = logout;
    $('pinIn').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });
    $('reloadBtn').onclick = function () { call('adminAll').then(setData).then(function () { toast('새로 불러왔어요.'); }).catch(function () { }); };
    document.querySelectorAll('#tabs button').forEach(function (b) { b.onclick = function () { setTab(b.dataset.tab); }; });
    if (PIN) login(true);
  }
  function login(auto) {
    if (auto !== true) PIN = $('pinIn').value.trim();
    var session = ++SESSION;
    API.call('adminAll', { pin: PIN }).then(function (d) {
      if (session !== SESSION) return;
      try { sessionStorage.setItem('oreumSangdamPin', PIN); } catch (e) { }
      $('pinIn').value = '';
      $('gate').classList.add('hidden'); $('app').classList.remove('hidden'); $('reloadBtn').classList.remove('hidden'); $('adminLogout').classList.remove('hidden');
      setData(d);
    }).catch(function (e) { if (session === SESSION && auto !== true) toast(e.message, true); });
  }
  function setTab(t) {
    TAB = t;
    document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === t); });
    ['sched', 'open', 'period', 'students', 'stats', 'consult', 'logs', 'settings'].forEach(function (k) { $('tab-' + k).classList.toggle('hidden', k !== t); });
    renderTab();
  }
  function renderAll() {
    renderNotifyMode();
    $('nowLbl').textContent = '기준 시각 ' + D.now;
    var st = D.students, today = D.today;
    var todayB = D.bookings.filter(function (b) { return b.date === today && b.status === 'booked'; });
    var upcoming = D.bookings.filter(function (b) { return b.date >= today && b.status === 'booked'; });
    var noDeep = upcoming.filter(function (b) { var s = sById(b.studentId); return s && !s.checks.deepOk; });
    var openSlots = D.slots.filter(function (s) { return s.date >= today && s.status !== 'closed'; });
    STAT_LISTS = {
      today: { title: '오늘 상담', kind: 'bk', items: todayB },
      upcoming: { title: '앞으로 예약', kind: 'bk', items: upcoming },
      noDeep: { title: '심층 분석 미확인 예약', kind: 'bk', items: noDeep },
      students: { title: '등록 학생', kind: 'st', items: st },
      open: { title: '열린 시간(남은)', kind: 'slot', items: openSlots }
    };
    function card(key, n, label, red) {
      return '<div class="stat-btn" role="button" tabindex="0" data-stat="' + key + '" title="눌러서 목록 보기"><b' + (red ? ' style="color:var(--red)"' : '') + '>' + n + '</b><span>' + label + ' ›</span></div>';
    }
    $('stats').innerHTML =
      card('today', todayB.length, '오늘 상담') +
      card('upcoming', upcoming.length, '앞으로 예약') +
      card('noDeep', noDeep.length, '심층 분석 미확인 예약', true) +
      card('students', st.length, '등록 학생') +
      card('open', openSlots.length, '열린 시간(남은)');
    $('stats').querySelectorAll('[data-stat]').forEach(function (el) {
      el.onclick = function () { statModal(el.dataset.stat); };
      el.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); statModal(el.dataset.stat); } };
    });
    renderTab();
  }
  var STAT_LISTS = {};
  function slotById(id) { return D.slots.filter(function (s) { return s.id === id; })[0]; }
  function bkTime(b) { var sl = slotById(b.slotId); return b.time || (sl && sl.time) || ''; }
  function statModal(key) {
    var L = STAT_LISTS[key]; if (!L) return;
    var items = L.items.slice(), rows;
    if (L.kind === 'bk') {
      items.sort(function (a, b) { var x = a.date + bkTime(a), y = b.date + bkTime(b); return x < y ? -1 : x > y ? 1 : 0; });
      rows = items.map(function (b) {
        var s = sById(b.studentId);
        return '<div class="slot bk"><span class="tm">' + (key === 'today' ? '' : U.dateLabel(b.date) + ' ') + esc(bkTime(b)) + '</span>' +
          '<span class="who grow">' + (s ? '<b>' + esc(s.name) + '</b> <span class="small mut">' + esc(s.school) + ' ' + esc(s.grade) + '학년</span> ' + deepBadge(s.checks) : '<span class="mut">학생 정보 없음</span>') + '</span>' +
          (s ? '<button class="btn sm pri" data-sc="' + s.id + '">상담 화면</button>' : '') + '</div>';
      });
    } else if (L.kind === 'st') {
      items.sort(function (a, b) { return a.name < b.name ? -1 : 1; });
      rows = items.map(function (s) {
        return '<div class="slot"><span class="who grow"><b>' + esc(s.name) + '</b> <span class="small mut">' + esc(s.school) + ' ' + esc(s.grade) + '학년</span> ' + deepBadge(s.checks) + '</span>' +
          '<button class="btn sm pri" data-sc="' + s.id + '">상담 화면</button></div>';
      });
    } else {
      items.sort(function (a, b) { var x = a.date + a.time, y = b.date + b.time; return x < y ? -1 : x > y ? 1 : 0; });
      var occ = {}; D.bookings.forEach(function (b) { if (b.status === 'booked' || b.status === 'done') occ[b.slotId] = b; });
      rows = items.map(function (sl) {
        var b = occ[sl.id], s = b && sById(b.studentId);
        return '<div class="slot ' + (b ? 'bk' : 'open') + '"><span class="tm">' + U.dateLabel(sl.date) + ' ' + esc(sl.time) + '</span>' +
          '<span class="who grow small">' + (s ? '<b>' + esc(s.name) + '</b> ' + esc(s.school) : '빈 시간') + '</span></div>';
      });
    }
    var bg = document.createElement('div'); bg.className = 'modal-bg';
    bg.innerHTML = '<div class="modal stat-modal"><h3>' + esc(L.title) + ' <span class="badge gray">' + items.length + '</span></h3>' +
      '<div class="slot-list" style="margin:10px 0">' + (rows.length ? rows.join('') : '<div class="empty small mut">해당하는 항목이 없습니다.</div>') + '</div>' +
      '<button class="btn block" data-x>닫기</button></div>';
    document.body.appendChild(bg);
    function close() { bg.remove(); document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    bg.onclick = function (e) { if (e.target === bg) close(); };
    bg.querySelector('[data-x]').onclick = close;
    bg.querySelectorAll('[data-sc]').forEach(function (btn) { btn.onclick = function () { close(); openConsult(btn.dataset.sc); }; });
  }
  function renderTab() {
    if (!D) return;
    ({ sched: rSched, open: rOpen, period: rPeriod, students: rStudents, stats: rStats, consult: rConsult, logs: rLogs, settings: rSettings })[TAB]();
  }
  function sById(id) { return D.students.filter(function (s) { return s.id === id; })[0]; }
  function deepBadge(c) {
    if (c.deepAdmin) return '<span class="badge">심층 확인(선생님)</span>';
    if (c.deepVerified === true) return '<span class="badge">심층 제출(자동확인)</span>';
    if (c.deepVerified === false) return c.deepSelf ? '<span class="badge amb">심층 체크했지만 응답 없음</span>' : '<span class="badge red">심층 미제출</span>';
    return c.deepSelf ? '<span class="badge blue">심층 제출(학생 체크)</span>' : '<span class="badge red">심층 미제출</span>';
  }
  function quickBadge(c) {
    if (c.quickVerified === true) return '<span class="badge">간이 제출</span>';
    return c.quickSelf ? '<span class="badge blue">간이(학생 체크)</span>' : '<span class="badge gray">간이 없음</span>';
  }

  // ───────── 상담 일정 ─────────
  function rSched() {
    var schools = D.settings.schools.split(',').map(function (s) { return s.trim(); });
    var occ = {}; D.bookings.forEach(function (b) { occ[b.slotId] = b; });
    var days = {};
    D.slots.forEach(function (s) { if (!F.past && s.date < D.today) return; (days[s.date] = days[s.date] || []).push(s); });
    var keys = Object.keys(days).sort();
    var h = '<div class="card"><div class="row">' +
      '<select id="fSchool" style="width:auto"><option value="">전체 학교</option>' + schools.map(function (s) { return '<option' + (F.school === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select>' +
      '<label class="agree" style="align-items:center"><input type="checkbox" id="fPast"' + (F.past ? ' checked' : '') + '> 지난 날짜도 보기</label>' +
      '<span class="right small mut">빈 칸을 눌러 학생을 직접 배정할 수 있어요.</span></div></div>';
    if (!keys.length) h += '<div class="card empty">열린 상담 시간이 없습니다. <b>시간 열기</b> 탭에서 추가해 주세요.</div>';
    keys.forEach(function (d) {
      var list = days[d].sort(function (a, b) { return a.time < b.time ? -1 : 1; });
      var rows = list.map(function (s) {
        var b = occ[s.id], st = b ? sById(b.studentId) : null;
        if (F.school && !(st && st.school === F.school)) { if (b || F.school) return ''; }
        if (b && st) {
          var warn = !st.checks.deepOk && b.status === 'booked';
          var stBadge = b.status === 'done' ? '<span class="badge">완료</span>' : b.status === 'noshow' ? '<span class="badge red">불참</span>' : '';
          return '<div class="slot bk' + (warn ? ' warn' : '') + '"><span class="tm">' + s.time + '</span>' +
            '<span class="who grow"><b>' + esc(st.name) + '</b> <span class="small mut">' + esc(st.school) + ' ' + esc(st.grade) + '학년</span> ' + deepBadge(st.checks) + ' ' + stBadge + '</span>' +
            '<button class="btn sm pri" data-consult="' + st.id + '">상담 화면</button>' +
            (b.status === 'booked' ? '<button class="btn sm" data-bs="done" data-b="' + b.id + '">완료</button><button class="btn sm" data-bs="noshow" data-b="' + b.id + '">불참</button><button class="btn sm red" data-bs="cancelled" data-b="' + b.id + '">취소</button>'
              : '<button class="btn sm" data-bs="booked" data-b="' + b.id + '">되돌리기</button>') + '</div>';
        }
        return '<div class="slot ' + (s.status === 'closed' ? 'closed' : 'open') + '"><span class="tm">' + s.time + '</span>' +
          '<span class="who grow small">' + (s.status === 'closed' ? '닫힘' : '빈 시간') + '</span>' +
          (s.status === 'closed' ? '<button class="btn sm" data-ss="open" data-s="' + s.id + '">열기</button>' : '<button class="btn sm" data-assign="' + s.id + '">학생 배정</button><button class="btn sm" data-ss="closed" data-s="' + s.id + '">닫기</button>') +
          '<button class="btn sm red" data-del="' + s.id + '">삭제</button></div>';
      }).join('');
      if (!rows) return;
      var cnt = list.filter(function (s) { return occ[s.id] && occ[s.id].status === 'booked'; }).length;
      h += '<div class="day-h"><h3>' + U.dateLabel(d) + (d === D.today ? ' · 오늘' : '') + '</h3><span class="badge gray">예약 ' + cnt + ' / ' + list.length + '</span>' +
        '<button class="btn sm right" data-remind="' + d + '">이날 상담 알림 보내기</button></div><div class="slot-list">' + rows + '</div>';
    });
    $('tab-sched').innerHTML = h;
    var root = $('tab-sched');
    $('fSchool').onchange = function () { F.school = this.value; rSched(); };
    $('fPast').onchange = function () { F.past = this.checked; rSched(); };
    root.querySelectorAll('[data-consult]').forEach(function (b) { b.onclick = function () { openConsult(b.dataset.consult); }; });
    root.querySelectorAll('[data-bs]').forEach(function (b) {
      b.onclick = function () {
        var s = b.dataset.bs, notify = false;
        if (s === 'cancelled') { if (!confirm('이 예약을 취소할까요?')) return; notify = confirm('학생에게 취소 문자를 보낼까요?'); }
        call('adminBookingStatus', { bookingId: b.dataset.b, status: s, notify: notify }).then(setData).catch(function () { });
      };
    });
    root.querySelectorAll('[data-ss]').forEach(function (b) { b.onclick = function () { call('adminSlotStatus', { id: b.dataset.s, status: b.dataset.ss }).then(setData).catch(function () { }); }; });
    root.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { call('adminDeleteSlots', { id: b.dataset.del }).then(setData).catch(function () { }); }; });
    root.querySelectorAll('[data-assign]').forEach(function (b) { b.onclick = function () { assignModal(b.dataset.assign); }; });
    root.querySelectorAll('[data-remind]').forEach(function (b) {
      b.onclick = function () {
        if (!confirm(U.dateLabel(b.dataset.remind) + ' 예약 학생 전원에게 상담 알림을 보낼까요?\n(심층 분석 미제출 학생에게는 제출 링크가 함께 갑니다)')) return;
        call('adminRemind', { date: b.dataset.remind }).then(function (d) { setData(d); toast((d.reminded || []).length + '명에게 처리했어요. 결과는 발송 기록에서 확인하세요.'); }).catch(function () { });
      };
    });
  }

  function assignModal(slotId) {
    var slot = D.slots.filter(function (s) { return s.id === slotId; })[0];
    var bg = document.createElement('div'); bg.className = 'modal-bg';
    var list = D.students.slice().sort(function (a, b) { return a.name < b.name ? -1 : 1; });
    bg.innerHTML = '<div class="modal"><h3>' + U.dateLabel(slot.date) + ' ' + slot.time + ' 학생 배정</h3>' +
      '<input type="text" id="asQ" placeholder="이름 검색"><div id="asList" style="max-height:300px;overflow:auto;margin:8px 0"></div>' +
      '<label class="agree"><input type="checkbox" id="asNotify" checked> 학생에게 예약 확정 문자 보내기</label>' +
      '<div style="height:10px"></div><button class="btn block" id="asClose">닫기</button></div>';
    document.body.appendChild(bg);
    function draw() {
      var q = $('asQ').value.trim();
      $('asList').innerHTML = list.filter(function (s) { return !q || s.name.indexOf(q) >= 0; }).map(function (s) {
        return '<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><span class="grow"><b>' + esc(s.name) + '</b> <span class="small mut">' + esc(s.school) + ' ' + esc(s.grade) + '</span>' + (s.booking ? ' <span class="badge amb">예약 있음 ' + esc(s.booking.date.slice(5)) + ' ' + esc(s.booking.time) + '</span>' : '') + '</span><button class="btn sm pri" data-pick="' + s.id + '">배정</button></div>';
      }).join('') || '<div class="empty">학생이 없습니다.</div>';
      $('asList').querySelectorAll('[data-pick]').forEach(function (b) {
        b.onclick = function () {
          call('adminBook', { studentId: b.dataset.pick, slotId: slotId, notify: $('asNotify').checked }).then(function (d) { bg.remove(); setData(d); toast('배정했어요.'); }).catch(function () { });
        };
      });
    }
    $('asQ').oninput = draw; draw();
    $('asClose').onclick = function () { bg.remove(); };
  }

  // ───────── 시간 열기 ─────────
  function rOpen() {
    var o = OPEN;
    var count = 0;
    o.ranges.forEach(function (r) { if (!r.start || !r.end) return; for (var t = r.start; U.addMin(t, o.step) <= r.end; t = U.addMin(t, o.step)) count++; });
    var h = '<div class="card"><h2>상담 시간 열기</h2>' +
      '<p class="small mut" style="margin:0 0 8px">날짜를 고르고 상담 가능한 시간대를 넣으면 ' + o.step + '분 단위로 칸이 만들어집니다. 이미 있는 칸은 건너뜁니다. 학생에게는 자기 학교 상담 기간 안의 칸만 보입니다.</p>' +
      '<label class="f">날짜</label><div class="row"><input type="date" id="oDate" style="width:auto"><button class="btn sm" id="oAddDate">추가</button></div>' +
      '<div class="row" style="margin-top:8px">' + (o.dates.length ? o.dates.map(function (d, i) { return '<span class="badge">' + U.dateLabel(d) + ' <a href="#" data-rmd="' + i + '" style="color:inherit">✕</a></span>'; }).join('') : '<span class="small mut">아직 고른 날짜가 없어요.</span>') + '</div>' +
      '<label class="f">시간대</label>' + o.ranges.map(function (r, i) {
        return '<div class="row" style="margin-bottom:6px"><input type="time" step="900" data-r="' + i + '" data-k="start" value="' + r.start + '" style="width:auto"> ~ <input type="time" step="900" data-r="' + i + '" data-k="end" value="' + r.end + '" style="width:auto">' +
          (o.ranges.length > 1 ? '<button class="btn sm red" data-rmr="' + i + '">빼기</button>' : '') + '</div>';
      }).join('') + '<button class="btn sm" id="oAddRange">+ 시간대 추가</button>' +
      '<label class="f">한 칸 길이</label><select id="oStep" style="width:auto">' + [15, 20, 30].map(function (m) { return '<option value="' + m + '"' + (o.step === m ? ' selected' : '') + '>' + m + '분</option>'; }).join('') + '</select>' +
      '<div class="note ok" style="margin-top:14px">날짜 ' + o.dates.length + '일 × 하루 ' + count + '칸 = 최대 <b>' + (o.dates.length * count) + '칸</b> 생성</div>' +
      '<button class="btn pri block" id="oGo"' + (o.dates.length && count ? '' : ' disabled') + '>시간 열기</button></div>';
    $('tab-open').innerHTML = h;
    $('oAddDate').onclick = function () { var v = $('oDate').value; if (v && o.dates.indexOf(v) < 0) { o.dates.push(v); o.dates.sort(); } rOpen(); };
    $('tab-open').querySelectorAll('[data-rmd]').forEach(function (a) { a.onclick = function (e) { e.preventDefault(); o.dates.splice(+a.dataset.rmd, 1); rOpen(); }; });
    $('tab-open').querySelectorAll('input[data-r]').forEach(function (i) { i.onchange = function () { o.ranges[+i.dataset.r][i.dataset.k] = i.value; rOpen(); }; });
    $('tab-open').querySelectorAll('[data-rmr]').forEach(function (b) { b.onclick = function () { o.ranges.splice(+b.dataset.rmr, 1); rOpen(); }; });
    $('oAddRange').onclick = function () { o.ranges.push({ start: '19:00', end: '21:00' }); rOpen(); };
    $('oStep').onchange = function () { o.step = +this.value; rOpen(); };
    $('oGo').onclick = function () {
      call('adminAddSlots', { dates: o.dates.join(','), ranges: o.ranges, step: o.step }).then(function (d) {
        setData(d); toast(d.added + '칸을 열었어요.'); o.dates = []; rOpen();
      }).catch(function () { });
    };
  }

  // ───────── 학교별 기간 ─────────
  function rPeriod() {
    var schools = D.settings.schools.split(',').map(function (s) { return s.trim(); });
    var list = D.periods.slice().sort(function (a, b) { return a.start < b.start ? -1 : 1; });
    var h = '<div class="card"><h2>학교별 상담 기간</h2>' +
      '<p class="small mut" style="margin:0 0 8px">시험 종료일이 학교마다 달라서, 학교(필요하면 학년)별로 상담받을 수 있는 날짜 범위를 정합니다. 학년을 \'전체\'로 두면 그 학교 모든 학년에 적용되고, 특정 학년 기간이 있으면 그쪽이 우선합니다.</p>' +
      '<div class="tbl-wrap"><table class="t"><tr><th>학교</th><th>학년</th><th>시작</th><th>종료</th><th>메모</th><th></th></tr>' +
      (list.length ? list.map(function (p) {
        return '<tr><td><b>' + esc(p.school) + '</b></td><td>' + (p.grade ? esc(p.grade) + '학년' : '전체') + '</td><td>' + U.dateLabel(p.start) + '</td><td>' + U.dateLabel(p.end) + '</td><td class="small">' + esc(p.note) + '</td>' +
          '<td><button class="btn sm" data-edit="' + p.id + '">고치기</button> <button class="btn sm red" data-del="' + p.id + '">삭제</button></td></tr>';
      }).join('') : '<tr><td colspan="6" class="empty">아직 정한 기간이 없습니다.</td></tr>') + '</table></div>' +
      '<h3>기간 추가 · 수정</h3><div class="row">' +
      '<select id="pSchool" style="width:auto">' + schools.map(function (s) { return '<option>' + esc(s) + '</option>'; }).join('') + '</select>' +
      '<select id="pGrade" style="width:auto"><option value="">전체 학년</option><option value="1">1학년</option><option value="2">2학년</option><option value="3">3학년</option></select>' +
      '<input type="date" id="pStart" style="width:auto"> ~ <input type="date" id="pEnd" style="width:auto">' +
      '<input type="text" id="pNote" placeholder="메모 (예: 시험 종료 12/5)" style="width:220px">' +
      '<button class="btn pri" id="pSave">저장</button></div>' +
      '<p class="small mut">같은 학교·학년을 다시 저장하면 기간이 바뀝니다.</p></div>';
    $('tab-period').innerHTML = h;
    $('pSave').onclick = function () {
      call('adminSetPeriod', { school: $('pSchool').value, grade: $('pGrade').value, start: $('pStart').value, end: $('pEnd').value, note: $('pNote').value })
        .then(function (d) { setData(d); toast('기간을 저장했어요.'); }).catch(function () { });
    };
    $('tab-period').querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { if (confirm('이 기간을 지울까요?')) call('adminDeletePeriod', { id: b.dataset.del }).then(setData).catch(function () { }); }; });
    $('tab-period').querySelectorAll('[data-edit]').forEach(function (b) {
      b.onclick = function () {
        var p = D.periods.filter(function (x) { return x.id === b.dataset.edit; })[0];
        $('pSchool').value = p.school; $('pGrade').value = p.grade || ''; $('pStart').value = p.start; $('pEnd').value = p.end; $('pNote').value = p.note || '';
      };
    });
  }

  // ───────── 학생 ─────────
  function rStudents() {
    var schools = D.settings.schools.split(',').map(function (s) { return s.trim(); });
    var recBy = {}; D.records.forEach(function (r) { (recBy[r.studentId] = recBy[r.studentId] || []).push(r); });
    var list = D.students.filter(function (s) {
      if (F.school && s.school !== F.school) return false;
      if (F.q && s.name.indexOf(F.q) < 0 && U.digits(s.phone).indexOf(F.q) < 0) return false;
      return true;
    }).sort(function (a, b) { return (a.school + a.grade + a.name) < (b.school + b.grade + b.name) ? -1 : 1; });
    var h = rosterCard() + '<div class="card"><div class="row"><input type="text" id="sQ" placeholder="이름·번호 검색" value="' + esc(F.q) + '" style="width:200px">' +
      '<select id="sSchool" style="width:auto"><option value="">전체 학교</option>' + schools.map(function (s) { return '<option' + (F.school === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select>' +
      '<span class="right small mut">' + list.length + '명 · 비밀번호 설정 ' + list.filter(function (s) { return s.hasPw; }).length + '명 · 학기 등급 빠진 학생 ' + list.filter(function (s) { return (s.missing || []).length; }).length + '명</span>' +
      '<button class="btn sm" id="sNotify">학기말 성적 입력 안내 문자</button></div>' +
      '<div class="tbl-wrap" style="margin-top:10px"><table class="t nw"><tr><th>이름</th><th>학교</th><th>연락처</th><th>학부모</th><th>로그인</th><th>서류</th><th>이번 시험</th><th>학기 등급</th><th>예약</th><th>보고서</th><th></th></tr>' +
      list.map(function (s) {
        var rs = recBy[s.id] || [];
        return '<tr><td><b>' + esc(s.name) + '</b>' + (s.source === '명단' ? '' : ' <span class="badge amb" title="메이크에듀 명단에 없는 학생">명단 외</span>') + '</td><td>' + esc(s.school) + ' ' + esc(s.grade) + '</td><td class="small">' + UI.phoneFmt(s.phone) + '</td><td class="small">' + (s.parentPhone ? UI.phoneFmt(s.parentPhone) : '<span class="badge amb">없음</span>') + '</td>' +
          '<td>' + (s.hasPw ? '<span class="badge">설정</span>' : '<span class="badge gray">아직</span>') + '</td>' +
          '<td>' + quickBadge(s.checks) + ' ' + deepBadge(s.checks) + '</td>' +
          '<td>' + (s.checks.scoreOk ? '<span class="badge">입력</span>' : '<span class="badge gray">없음</span>') + '</td>' +
          '<td>' + ((s.missing || []).length ? '<span class="badge amb" title="' + esc(s.missing.join(', ')) + '">' + s.missing.length + '학기 빠짐</span>' : '<span class="badge">완료</span>') + '</td>' +
          '<td class="small">' + (s.booking ? U.dateLabel(s.booking.date) + ' ' + s.booking.time : '<span class="mut">-</span>') + '</td>' +
          '<td>' + (rs.length ? (rs.some(function (r) { return r.sentAt; }) ? '<span class="badge">발송</span>' : '<span class="badge amb">작성중</span>') : '') + '</td>' +
          '<td><button class="btn sm pri" data-consult="' + s.id + '">상담 화면</button></td></tr>';
      }).join('') + '</table></div>' + (list.length ? '' : '<div class="empty">학생이 없습니다. 위에서 메이크에듀 명단을 가져와 주세요.</div>') + '</div>';
    $('tab-students').innerHTML = h;
    $('sQ').oninput = function () { F.q = this.value.trim(); var pos = this.selectionStart; rStudents(); $('sQ').focus(); $('sQ').setSelectionRange(pos, pos); };
    $('sSchool').onchange = function () { F.school = this.value; rStudents(); };
    $('sNotify').onclick = function () {
      call('adminNotifyUpdate', { school: F.school, preview: true }).then(function (r) {
        if (!r.targets.length) return toast('학기말 등급이 빠진 학생이 없어요.');
        var who = (F.school || '전체 학교') + ' 학생 중 학기 등급이 빠진 ' + r.targets.length + '명';
        if (!confirm(who + '에게 입력 안내 문자를 보낼까요?\n\n[문자 예시]\n' + r.sample)) return;
        return call('adminNotifyUpdate', { school: F.school }).then(function (d) { setData(d); toast((d.notified || []).length + '명에게 처리했어요. 결과는 발송 기록에서 확인하세요.'); });
      }).catch(function () { });
    };
    $('tab-students').querySelectorAll('[data-consult]').forEach(function (b) { b.onclick = function () { openConsult(b.dataset.consult); }; });
    bindRoster();
  }

  // ───────── 메이크에듀 명단 가져오기 ─────────
  // 메이크에듀 '원생목록' 엑셀은 학원 전체 원생이 들어 있음 → 담임강사로 걸러서 가져옴
  var RO = null;   // { head:[], rows:[[...]], map:{...}, teacher:'윤은규' } 또는 { result }
  var RO_FIELDS = [['name', '이름'], ['school', '학교'], ['grade', '학년'], ['phone', '학생 연락처'], ['parentPhone', '학부모 연락처'],
    ['teacher', '담임강사'], ['classes', '수업'], ['active', '재원여부']];
  var RO_SHOW = ['name', 'school', 'grade', 'phone', 'parentPhone', 'classes'];
  function guessCol(head, key) {
    var pats = {
      name: [/^(학생|원생)?(이름|성명)$/, /이름|성명|원생명|학생명/],
      school: [/^학교$/, /학교/],
      grade: [/^학년$/, /학년/],
      phone: [/(학생|원생|본인).*(연락처|전화|휴대폰|핸드폰)/, /^(연락처|휴대폰|핸드폰|전화번호|휴대전화)$/],
      parentPhone: [/^(학부모|보호자|부모|어머니|아버지).*(연락처|전화|휴대폰|핸드폰)/, /학부모|보호자|부모|어머니|아버지/],
      teacher: [/담임/, /강사|선생/],
      classes: [/^수업$/, /수강|반이름|수업/],
      active: [/재원/]
    }[key];
    for (var p = 0; p < pats.length; p++) for (var i = 0; i < head.length; i++) {
      var hh = String(head[i]).replace(/\s/g, '');
      if (key === 'phone' && /학부모|보호자|부모|어머니|아버지/.test(hh)) continue;
      if (key === 'parentPhone' && /기타|이름|알림|구분/.test(hh)) continue;   // '기타보호자연락처', '보호자이름' 등 제외
      if (pats[p].test(hh)) return i;
    }
    return -1;
  }
  function roCell(row, k) { var m = RO.map; return m[k] >= 0 ? String(row[m[k]] == null ? '' : row[m[k]]).trim() : ''; }
  function roTeachers() {
    var c = {};
    RO.rows.forEach(function (row) { roCell(row, 'teacher').split(',').forEach(function (t) { t = t.trim(); if (t) c[t] = (c[t] || 0) + 1; }); });
    return Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).map(function (t) { return [t, c[t]]; });
  }
  function rosterCard() {
    var h = '<div class="card"><h2>메이크에듀 명단 가져오기</h2>' +
      '<p class="small mut" style="margin:0 0 8px">메이크에듀 원생목록 엑셀(행정 업무\\원생목록 폴더의 최신 파일)을 올리면 학교·학년·학생 번호·학부모 번호를 미리 저장합니다. 학원 전체 명단이라 <b>담임강사</b>로 걸러서 가져오고, 고등학생·재원생만 들어갑니다. 같은 학생(이름+번호)은 새로 만들지 않고 정보만 갱신하니 새 파일이 나올 때마다 다시 올리면 됩니다.</p>' +
      '<label class="btn sm" style="cursor:pointer">엑셀 파일 고르기<input type="file" id="roFile" accept=".xlsx,.xls,.csv" class="hidden"></label>';
    if (RO && RO.rows) {
      var list = rosterRows(), all = RO.rows.length;
      if (RO.map.teacher >= 0) {
        h += '<h3>누구 학생을 가져올까요?</h3><select id="roTeacher" style="width:auto"><option value="">전체 (' + all + '명)</option>' +
          roTeachers().map(function (t) { return '<option value="' + esc(t[0]) + '"' + (RO.teacher === t[0] ? ' selected' : '') + '>' + esc(t[0]) + ' (' + t[1] + '명)</option>'; }).join('') + '</select>';
      }
      h += '<details style="margin-top:10px"><summary class="small">열 연결 확인 (자동으로 맞춤, 틀리면 고르기)</summary><div class="row" style="margin-top:6px">' + RO_FIELDS.map(function (f) {
        return '<label class="small">' + f[1] + '<br><select data-rmap="' + f[0] + '" style="width:auto"><option value="-1">(없음)</option>' +
          RO.head.map(function (x, i) { return '<option value="' + i + '"' + (RO.map[f[0]] === i ? ' selected' : '') + '>' + esc(x || ('열' + (i + 1))) + '</option>'; }).join('') + '</select></label>';
      }).join('') + '</div></details>';
      var prev = list.slice(0, 8);
      h += '<h3>미리보기 (가져올 ' + list.length + '명 중 ' + prev.length + '명)</h3><div class="tbl-wrap"><table class="t nw"><tr>' +
        RO_SHOW.map(function (k) { return '<th>' + RO_FIELDS.filter(function (f) { return f[0] === k; })[0][1] + '</th>'; }).join('') + '</tr>' +
        prev.map(function (r) {
          return '<tr><td>' + esc(r.name) + '</td><td>' + esc(U.normSchool(r.school)) + '</td><td>' + esc(r.grade) + '</td><td>' + esc(UI.phoneFmt(r.phone)) + '</td><td>' + esc(UI.phoneFmt(r.parentPhone)) + '</td><td class="small">' + esc(r.classes) + '</td></tr>';
        }).join('') +
        '</table></div><p class="small mut">이름 뒤 괄호(구분용)는 떼고, [대괄호] 원생·중학생·퇴원생은 가져올 때 건너뜁니다.</p>' +
        '<button class="btn pri" id="roGo">' + list.length + '명 가져오기</button> <button class="btn" id="roCancel">취소</button>';
    }
    if (RO && RO.result) {
      var r = RO.result;
      h += '<div class="note ok" style="margin-top:10px">새로 추가 <b>' + r.added + '</b>명 · 정보 갱신 <b>' + r.updated + '</b>명 · 변동 없음 ' + r.unchanged + '명' +
        (r.skipped.length ? '<br>건너뜀 ' + r.skipped.length + '건: ' + r.skipped.slice(0, 10).map(esc).join(', ') + (r.skipped.length > 10 ? ' …' : '') : '') + '</div>';
    }
    return h + '</div>';
  }
  function rosterRows() {
    return RO.rows.map(function (row) {
      return { name: roCell(row, 'name'), school: roCell(row, 'school'), grade: roCell(row, 'grade'), phone: roCell(row, 'phone'), parentPhone: roCell(row, 'parentPhone'),
        classes: roCell(row, 'classes'), teacher: roCell(row, 'teacher'), active: roCell(row, 'active') };
    }).filter(function (r) {
      if (!r.name) return false;
      if (RO.teacher && r.teacher.split(',').map(function (t) { return t.trim(); }).indexOf(RO.teacher) < 0) return false;
      if (/^(X|N|퇴원|아니오)$/i.test(r.active)) return false;
      return true;
    });
  }
  // 메이크에듀 파일은 시트 범위 표시가 'A1'로만 적혀 있어, 실제 칸을 보고 범위를 다시 잡음
  function fixRange(ws) {
    var maxR = 0, maxC = 0;
    Object.keys(ws).forEach(function (k) { if (k.charAt(0) === '!') return; var a = XLSX.utils.decode_cell(k); if (a.r > maxR) maxR = a.r; if (a.c > maxC) maxC = a.c; });
    ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
    return ws;
  }
  function bindRoster() {
    $('roFile').onchange = function () {
      var f = this.files && this.files[0]; if (!f) return;
      if (!window.XLSX) return toast('엑셀 읽기 도구를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.', true);
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var wb = XLSX.read(new Uint8Array(fr.result), { type: 'array' });
          var aoa = XLSX.utils.sheet_to_json(fixRange(wb.Sheets[wb.SheetNames[0]]), { header: 1, raw: false, defval: '' });
          var hi = 0;   // 머리글 행: '이름'류 단어가 있는 첫 행
          for (var i = 0; i < Math.min(aoa.length, 15); i++) { if (aoa[i].some(function (c) { return /이름|성명|원생명|학생명/.test(String(c)); })) { hi = i; break; } }
          var head = aoa[hi].map(String);
          var map = {}; RO_FIELDS.forEach(function (fd) { map[fd[0]] = guessCol(head, fd[0]); });
          RO = { head: head, rows: aoa.slice(hi + 1).filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); }), map: map, teacher: '' };
          if (map.teacher >= 0) {
            var want = D.settings.rosterTeacher || '';
            if (want && roTeachers().some(function (t) { return t[0] === want; })) RO.teacher = want;
          }
          rStudents();
          if (map.name < 0 || map.phone < 0) toast('이름이나 학생 연락처 열을 못 찾았어요. 열 연결을 직접 골라 주세요.', true);
        } catch (e) { toast('파일을 읽지 못했어요: ' + e.message, true); }
      };
      fr.readAsArrayBuffer(f);
    };
    if ($('roTeacher')) $('roTeacher').onchange = function () { RO.teacher = this.value; rStudents(); };
    document.querySelectorAll('[data-rmap]').forEach(function (s) { s.onchange = function () { RO.map[s.dataset.rmap] = +s.value; rStudents(); }; });
    if ($('roCancel')) $('roCancel').onclick = function () { RO = null; rStudents(); };
    if ($('roGo')) $('roGo').onclick = function () {
      if (RO.map.name < 0 || RO.map.phone < 0) return toast('이름과 학생 연락처 열은 꼭 골라 주세요.', true);
      call('adminImportRoster', { rows: rosterRows() }).then(function (d) { RO = { result: d.importResult }; setData(d); toast('명단을 가져왔어요.'); }).catch(function () { });
    };
  }

  // ───────── 시험 평균 (학교·학년 공유) ─────────
  var SF = { school: '', grade: '', term: '' };
  function rStats() {
    var schools = D.settings.schools.split(',').map(function (s) { return s.trim(); });
    if (!SF.term) SF.term = D.settings.currentTerm;
    var list = D.examStats.filter(function (r) {
      return (!SF.school || U.normSchool(r.school) === U.normSchool(SF.school)) && (!SF.grade || String(r.grade) === SF.grade) && (!SF.term || r.term === SF.term);
    }).sort(function (a, b) { return (a.year + a.school + a.grade + a.subject) < (b.year + b.school + b.grade + b.subject) ? 1 : -1; });
    var opt = function (arr, cur, lab) { return arr.map(function (v) { return '<option value="' + esc(v) + '"' + (cur === v ? ' selected' : '') + '>' + esc(lab ? lab(v) : v) + '</option>'; }).join(''); };
    var gl = function (g) { return g + '학년'; };
    var h = '<div class="card"><h2>시험 과목 평균</h2>' +
      '<p class="small mut" style="margin:0 0 8px">같은 학교·학년·시험의 과목 평균은 학생 한 명이 넣으면 모두에게 자동으로 들어갑니다. 먼저 들어온 학생 값이 기준이 되고, 여기서 고치면 선생님 값이 우선합니다. 성적표 사진으로 넣어도 평균이 함께 채워집니다.</p>' +
      '<div class="row"><select id="sfSchool" style="width:auto"><option value="">전체 학교</option>' + opt(schools, SF.school) + '</select>' +
      '<select id="sfGrade" style="width:auto"><option value="">전체 학년</option>' + opt(['1', '2', '3'], SF.grade, gl) + '</select>' +
      '<select id="sfTerm" style="width:auto"><option value="">전체 시험</option>' + opt(CORE.TERMS['내신'], SF.term) + '</select></div>' +
      '<div class="tbl-wrap" style="margin-top:10px"><table class="t"><tr><th>학년도</th><th>학교</th><th>학년</th><th>시험</th><th>과목</th><th>평균</th><th>출처</th><th></th></tr>' +
      (list.length ? list.map(function (r) {
        return '<tr><td>' + esc(r.year) + '</td><td>' + esc(r.school) + '</td><td>' + esc(r.grade) + '</td><td>' + esc(r.term) + '</td><td><b>' + esc(r.subject) + '</b></td>' +
          '<td><input type="number" step="0.1" value="' + esc(r.avg) + '" data-stat="' + r.id + '" style="width:90px;padding:5px 8px"></td>' +
          '<td class="small">' + (r.source === '선생님' ? '<span class="badge">선생님</span>' : '<span class="badge blue">학생 ' + esc(r.by) + '</span>') + '<div class="mut">' + esc(r.updatedAt) + '</div></td>' +
          '<td><button class="btn sm red" data-sdel="' + r.id + '">삭제</button></td></tr>';
      }).join('') : '<tr><td colspan="8" class="empty">아직 들어온 평균이 없습니다.</td></tr>') + '</table></div>' +
      '<h3>직접 추가</h3><div class="row">' +
      '<select id="saSchool" style="width:auto">' + opt(schools, SF.school) + '</select>' +
      '<select id="saGrade" style="width:auto">' + opt(['1', '2', '3'], SF.grade, gl) + '</select>' +
      '<select id="saTerm" style="width:auto">' + opt(CORE.TERMS['내신'], SF.term) + '</select>' +
      '<input type="text" id="saSubj" placeholder="과목 (예: 국어)" style="width:140px"><input type="number" step="0.1" id="saAvg" placeholder="평균" style="width:100px">' +
      '<input type="number" id="saYear" value="' + esc(D.schoolYear) + '" style="width:90px" title="학년도">' +
      '<button class="btn pri" id="saGo">저장</button></div></div>';
    $('tab-stats').innerHTML = h;
    $('sfSchool').onchange = function () { SF.school = this.value; rStats(); };
    $('sfGrade').onchange = function () { SF.grade = this.value; rStats(); };
    $('sfTerm').onchange = function () { SF.term = this.value; rStats(); };
    $('tab-stats').querySelectorAll('[data-stat]').forEach(function (i) {
      i.onchange = function () {
        var r = D.examStats.filter(function (x) { return x.id === i.dataset.stat; })[0];
        call('adminSetStat', { school: r.school, year: r.year, grade: r.grade, term: r.term, subject: r.subject, avg: i.value }).then(function (d) { setData(d); toast('평균을 고쳤어요.'); }).catch(function () { });
      };
    });
    $('tab-stats').querySelectorAll('[data-sdel]').forEach(function (b) { b.onclick = function () { if (confirm('이 평균을 지울까요?')) call('adminDeleteStat', { id: b.dataset.sdel }).then(setData).catch(function () { }); }; });
    $('saGo').onclick = function () {
      call('adminSetStat', { school: $('saSchool').value, grade: $('saGrade').value, term: $('saTerm').value, subject: $('saSubj').value, avg: $('saAvg').value, year: $('saYear').value })
        .then(function (d) { setData(d); toast('저장했어요.'); }).catch(function () { });
    };
  }

  // ───────── 상담 화면 ─────────
  function openConsult(id) {
    call('adminStudent', { studentId: id }).then(function (v) {
      STU = v; AEXAM = null; A_OCR = null;
      var drafts = (v.records || []).filter(function (r) { return !r.sentAt; }).slice().sort(function (a, b) {
        return String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''));
      });
      REC_ID = drafts.length ? drafts[0].id : null;
      $('tabConsult').classList.remove('hidden'); $('tabConsult').textContent = '상담 화면 · ' + v.student.name;
      setTab('consult'); window.scrollTo({ top: 0 });
    }).catch(function () { });
  }

  function rConsult() {
    if (!STU) { $('tab-consult').innerHTML = '<div class="card empty">학생 목록이나 일정에서 <b>상담 화면</b>을 눌러 주세요.</div>'; return; }
    var v = STU, s = v.student, c = v.checks;
    var rec = (v.records || []).filter(function (r) { return r.id === REC_ID; })[0] || {};
    var forms = v.forms;
    var qa = function (pairs, title) {
      if (pairs === null || pairs === undefined) return '<div class="small mut">' + title + ': 응답시트가 연결되지 않았습니다. (설정 탭)</div>';
      if (!pairs.length) return '<div class="small mut">' + title + ': 일치하는 응답이 없습니다.</div>';
      return pairs.map(function (p) { return '<div class="qa"><div class="q">' + esc(p[0]) + '</div>' + UI.br(p[1]) + '</div>'; }).join('');
    };
    var hist = (v.history || []).slice().sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; });
    var stName = { booked: '예약', done: '완료', noshow: '불참', cancelled: '취소', changed: '변경 전' };

    var left = '<div class="card"><h2>' + esc(s.name) + ' <span class="small mut">' + esc(s.school) + ' ' + esc(s.grade) + '학년</span></h2>' +
      '<div class="kv"><span class="k">학생 번호</span><span>' + UI.phoneFmt(s.phone) + '</span>' +
      (s.classes ? '<span class="k">수업</span><span class="small">' + esc(s.classes) + '</span>' : '') +
      '<span class="k">학부모 번호</span><span><input type="tel" id="cParent" value="' + esc(UI.phoneFmt(s.parentPhone)) + '" style="padding:5px 8px"></span>' +
      '<span class="k">예약</span><span>' + (v.booking ? esc(v.booking.label) : '<span class="mut">없음</span>') + '</span>' +
      '<span class="k">서류</span><span>' + quickBadge(c) + ' ' + deepBadge(c) + '</span>' +
      '<span class="k">로그인</span><span>' + (s.hasPw ? '<span class="badge">비밀번호 설정</span>' : '<span class="badge gray">아직 안 들어옴</span>') + (s.locked ? ' <span class="badge red">잠김</span>' : '') + (s.source === '명단' ? ' <span class="badge gray">메이크에듀 명단</span>' : ' <span class="badge amb">명단 외 직접 등록</span>') +
      (s.hasPw || s.locked ? ' <button class="btn sm" id="cResetPw">비밀번호 초기화</button>' : '') + '</span></div>' +
      '<label class="agree" style="margin-top:10px"><input type="checkbox" id="cDeepAdmin"' + (c.deepAdmin ? ' checked' : '') + '> 심층 분석 제출을 선생님이 직접 확인함</label>' +
      '<label class="f">선생님 메모 (학생에게 안 보임)</label><textarea id="cMemo" style="min-height:60px">' + esc(s.memo) + '</textarea>' +
      '<div class="row" style="margin-top:8px"><button class="btn sm pri" id="cSaveInfo">정보 저장</button><button class="btn sm red right" id="cDelStu">학생 삭제</button></div></div>' +

      '<div class="card"><h2>진학 목표</h2><div class="kv">' +
      '<span class="k">희망 대학</span><span>' + (esc(s.goalUnivs) || '<span class="mut">-</span>') + '</span>' +
      '<span class="k">마지노선</span><span>' + (esc(s.marginUniv) || '<span class="mut">-</span>') + '</span>' +
      '<span class="k">희망 학과</span><span>' + (esc(s.majors) || '<span class="mut">-</span>') + '</span>' +
      '<span class="k">논술 준비 의향</span><span>' + (esc(s.nonsulIntent) || '<span class="mut">미입력</span>') + '</span>' +
      '<span class="k">진로 메모</span><span>' + (UI.br(s.careerMemo) || '<span class="mut">-</span>') + '</span></div>' +
      '<div class="row" style="margin-top:10px"><button class="btn sm" id="cToLine">대학라인상담으로 보내기</button><span class="small mut">성적과 진학 목표를 파일로 받아 대학라인상담 프로그램에서 엽니다. 전화번호는 담지 않습니다.</span></div></div>' +

      '<div class="card"><h2>성적 추이</h2>' +
      ((v.missing || []).length ? '<div class="note amb small">학기말 등급 없음: ' + v.missing.map(esc).join(', ') + '</div>' : '') +
      '<h3>내신 등급 (학기별)</h3><div id="cTbNx"></div><h3>내신 원점수 (시험별)</h3><div id="cTbNxRaw"></div><h3>모의고사 등급</h3><div id="cTbMo"></div>' +
      examTable(v.scores) +
      '<h3>성적 추가 · 수정</h3>' + aExamForm() + '</div>' +

      '<div class="card"><h2>심층 분석 응답</h2>' + (forms && forms.error ? '<div class="note red">' + esc(forms.error) + '</div>' : qa(forms ? forms.deep : null, '심층 분석')) + '</div>' +
      '<div class="card"><h2>간이 분석 응답</h2>' + qa(forms ? forms.quick : null, '간이 분석') + '</div>' +
      '<div class="card"><h2>예약 이력</h2>' + (hist.length ? hist.map(function (b) { return '<div class="small" style="padding:4px 0">' + U.dateLabel(b.date) + ' ' + b.time + ' · ' + (stName[b.status] || b.status) + (b.note ? ' · ' + esc(b.note) : '') + ' <span class="mut">(' + esc(b.createdAt) + ')</span></div>'; }).join('') : '<div class="small mut">없음</div>') + '</div>';

    var recs = v.records || [];
    var right = '<div class="card"><h2>상담 기록 · 학부모 보고서</h2>' +
      '<div class="row"><select id="rSel" style="width:auto">' + recs.map(function (r) { return '<option value="' + r.id + '"' + (r.id === REC_ID ? ' selected' : '') + '>' + esc(r.title) + (r.sentAt ? ' (발송 ' + esc(r.sentAt.slice(5)) + ')' : ' (작성중)') + '</option>'; }).join('') + '<option value=""' + (!REC_ID ? ' selected' : '') + '>+ 새 기록</option></select>' +
      (rec.sentAt ? '<span class="badge">발송됨 ' + esc(rec.sentAt) + '</span>' : '') + '</div>' +
      '<p class="small mut" style="margin:8px 0 12px">새 상담은 <b>+ 새 기록</b>을 골라 작성해 주세요. 작성 중인 기록이 있으면 최근 수정한 기록을 먼저 엽니다.</p>' +
      draftPanel(rec) +
      fld('title', '보고서 제목', rec.title || (D.settings.examLabel + ' 상담'), true) +
      fld('position', '1. 학생의 현재 위치', rec.position, false, '이번 시험 점수·등급, 반/학년에서의 위치, 영역별 강점과 약점') +
      fld('trend', '2. 성적 추이 해석', rec.trend, false, '그래프는 보고서에 자동으로 들어갑니다. 흐름에 대한 해석만 적어 주세요.') +
      '<label class="f">3. 지망 가능 대학 <button type="button" class="btn sm" id="rLinePaste" style="margin-left:6px">대학라인상담 결과 붙여넣기</button></label>' +
      '<div class="row"><div class="grow">' + fldIn('univReach', '상향(도전)', rec.univReach) + '</div></div>' +
      '<div class="row"><div class="grow">' + fldIn('univFit', '적정', rec.univFit) + '</div></div>' +
      '<div class="row"><div class="grow">' + fldIn('univSafe', '안정', rec.univSafe) + '</div></div>' +
      '<label class="f" for="r_admissionReason">전형 제안 이유 <span class="mut">(학부모 결과지에 표시)</span></label>' +
      '<textarea id="r_admissionReason" maxlength="4000" placeholder="체크한 전형을 제안하는 이유와 추가로 확인할 내용을 적어 주세요.">' + esc(ParentReport.details(rec).admissionReason || '') + '</textarea>' +
      '<p class="small mut" style="margin:6px 0 0">입시 방향 묶음에서 고른 전형과 이 이유가 결과지의 전형 안내에 들어갑니다.</p>' +
      fld('direction', '4. 앞으로의 공부 방향', rec.direction, false, '다음 시험·방학까지 무엇을 어떻게') +
      fld('opinion', '5. 선생님 종합 의견', rec.opinion, false, '점수 → 강점 → 약점 → 학생 다짐 → 마무리') +
      fld('recommend', '방학 수업 추천', rec.recommend, true, '예) 고전문법, 독해심화') +
      '<div class="row" style="margin-top:14px"><button class="btn pri" id="rSave">저장</button>' +
      '<button class="btn" id="rView"' + (rec.token ? '' : ' disabled') + '>보고서 미리보기</button>' +
      '<button class="btn" id="rMsg"' + (rec.id ? '' : ' disabled') + '>발송 문구 보기</button></div>' +
      '<div id="rMsgBox"></div>' +
      '<div class="note amb small" style="margin-top:12px">보고서는 링크로 전달됩니다. 솔라피로 바로 보내거나, <b>문구 복사</b>로 메이크에듀 알림톡에 붙여 넣어도 됩니다.</div>' +
      '<label class="agree"><input type="checkbox" id="rToStu"> 학생 번호로도 보내기</label>' +
      '<div style="height:8px"></div><button class="btn pri block" id="rSend"' + (rec.id && (notifyMode() === 'test' || notifyMode() === 'on') ? '' : ' disabled') + '>' + (notifyMode() === 'on' ? '학부모에게 보고서 발송' : notifyMode() === 'test' ? '보고서 발송 시험' : '보고서 발송 꺼짐') + '</button></div>';

    $('tab-consult').innerHTML = '<div class="consult"><div>' + left + '</div><div>' + right + '</div></div>';
    drawCharts();
    bindConsult(rec);
  }
  function fld(k, label, val, single, ph) {
    return '<label class="f">' + label + '</label>' + (single
      ? '<input type="text" id="r_' + k + '" value="' + esc(val) + '" placeholder="' + esc(ph || '') + '">'
      : '<textarea id="r_' + k + '" placeholder="' + esc(ph || '') + '">' + esc(val) + '</textarea>');
  }
  function fldIn(k, label, val) { return '<input type="text" id="r_' + k + '" value="' + esc(val) + '" placeholder="' + label + '" style="margin-bottom:6px">'; }
  function drawCharts() {
    UI.trendBlock('cTbNx', STU.scores, '내신', { mode: 'rank', emptyText: '학기말 등급이 없습니다.' });
    UI.trendBlock('cTbNxRaw', STU.scores, '내신', { mode: 'raw', emptyText: '시험 원점수가 없습니다.' });
    UI.trendBlock('cTbMo', STU.scores, '모의', { mode: 'rank', emptyText: '모의고사 성적이 없습니다.' });
  }

  function examTable(scores) {
    var all = UI.groupExams(scores, '내신').concat(UI.groupExams(scores, '모의'));
    if (!all.length) return '<div class="empty">입력된 성적이 없습니다.</div>';
    return '<div class="tbl-wrap"><table class="t">' + all.map(function (e) {
      return '<tr><td style="white-space:nowrap"><span class="badge ' + (e.kind === '모의' ? 'blue' : '') + '">' + e.kind + '</span> ' + esc(e.label) + '</td><td class="small">' +
        e.rows.map(function (r) { return '<b>' + esc(r.subject) + '</b> ' + esc(r.raw || '-') + (r.rank ? '/' + esc(r.rank) : '') + (r.percentile ? ' (백' + esc(r.percentile) + ')' : '') + (r.avg ? ' (평' + esc(r.avg) + ')' : ''); }).join(' · ') +
        '</td><td style="white-space:nowrap"><button class="btn sm" data-aedit="' + esc(e.examKey) + '">고치기</button><button class="btn sm red" data-adel="' + esc(e.examKey) + '">삭제</button></td></tr>';
    }).join('') + '</table></div>';
  }
  function aNew(kind, from) {
    if (from) return { kind: from.kind, grade: from.grade, term: from.term, rows: from.rows.map(function (r) { return { subject: r.subject, raw: r.raw, rank: r.rank, x: r.kind === '모의' ? r.percentile : r.avg }; }) };
    return { kind: kind, grade: STU.student.grade || '1', term: '', rows: ['국어', '수학', '영어'].map(function (s) { return { subject: s, raw: '', rank: '', x: '' }; }) };
  }
  function aExamForm() {
    if (!AEXAM) AEXAM = aNew('내신');
    var e = AEXAM, terms = CORE.TERMS[e.kind];
    return '<div class="row" style="margin-bottom:6px"><label class="btn sm" style="cursor:pointer">사진으로 넣기 (성적표·나이스 캡처)<input type="file" accept="image/*" id="aPhoto" class="hidden"></label><span class="small mut">여러 학기도 한 번에 읽고, 확인 후 저장합니다.</span></div>' +
      '<div id="aOcrBox"></div>' +
      '<div class="row"><select id="aKind" style="width:auto"><option' + (e.kind === '내신' ? ' selected' : '') + '>내신</option><option value="모의"' + (e.kind === '모의' ? ' selected' : '') + '>모의고사</option></select>' +
      '<select id="aGrade" style="width:auto">' + ['1', '2', '3'].map(function (g) { return '<option value="' + g + '"' + (String(e.grade) === g ? ' selected' : '') + '>' + g + '학년</option>'; }).join('') + '</select>' +
      '<select id="aTerm" style="width:auto"><option value="">시기</option>' + terms.map(function (t) { return '<option' + (e.term === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></div>' +
      '<table class="t score-grid" style="margin-top:6px"><tr><th>과목</th><th>원점수</th><th>등급</th><th>' + (e.kind === '모의' ? '백분위' : '평균') + '</th></tr>' +
      e.rows.map(function (r, i) {
        return '<tr>' + ['subject', 'raw', 'rank', 'x'].map(function (k) { return '<td><input type="' + (k === 'subject' ? 'text' : 'number') + '" data-ai="' + i + '" data-ak="' + k + '" value="' + esc(r[k]) + '"></td>'; }).join('') + '</tr>';
      }).join('') + '</table><div class="row" style="margin-top:6px"><button class="btn sm" id="aRow">+ 과목</button><button class="btn sm pri" id="aSave">성적 저장</button></div>';
  }

  // ───────── 대학라인상담 연결 ─────────
  // 보내기: 학교·학년·이름과 성적, 진학 목표만 담습니다(학생·학부모 번호는 넣지 않음).
  function downloadLine(v) {
    var s = v.student;
    var out = {
      type: 'oreum-sangdam-link', version: 1, from: '오름 상담 예약', exportedAt: new Date().toISOString(),
      schoolYear: v.current && v.current.year || '',
      student: { name: s.name || '', school: s.school || '', grade: s.grade || '' },
      goal: { goalUnivs: s.goalUnivs || '', marginUniv: s.marginUniv || '', majors: s.majors || '', careerMemo: s.careerMemo || '' },
      scores: (v.scores || []).map(function (r) { return { kind: r.kind, year: r.year, grade: r.grade, term: r.term, subject: r.subject, raw: r.raw, rank: r.rank, percentile: r.percentile, avg: r.avg }; })
    };
    var blob = new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = (s.school || '') + '_' + (s.grade || '') + '학년_' + (s.name || '학생') + '_라인상담.json';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast('파일을 내려받았어요. 대학라인상담의 ‘상담 예약 파일 불러오기’로 여세요.');
  }
  // 붙여넣기: 라인상담 ‘보고서용 복사’ 글을 상향·적정·안정 세 줄로 나눕니다.
  function parseLine(t) {
    t = String(t || ''); if (t.indexOf('[대학라인상담]') < 0) return null;
    var o = { univReach: '', univFit: '', univSafe: '' }, map = { '상향': 'univReach', '적정': 'univFit', '안정': 'univSafe' };
    t.split(/\r?\n/).forEach(function (l) { var m = l.match(/^\s*(상향|적정|안정)[^:：]*[:：]\s*(.*)$/); if (m) o[map[m[1]]] = m[2].trim(); });
    return o;
  }

  // ───────── 체크로 리포트 의견 만들기 (가정통신문 탭 방식) ─────────
  function draftChecked(rec) {
    var saved = null;
    try { saved = JSON.parse(rec.reportDetails || '{}').consultChecks; } catch (e) { saved = null; }
    if (typeof saved === 'string') return saved ? saved.split(',') : [];
    return ConsultDraft.suggest(ConsultDraft.summary(STU.scores || []), draftAdvice());   // 처음엔 성적 흐름으로 몇 개를 미리 켜 둠
  }
  function draftAdvice() { return ConsultDraft.advise(STU.student, STU.scores || [], STU.current && STU.current.year); }
  function adviceRange(r) { return r ? r.map(function (v) { return +v.toFixed(1); }).join('~') + '%' : '자료 없음'; }
  function adviceMap(adv) {
    if (!adv.commonAreas.length) return '<div class="small mut">내신과 모의에 공통으로 입력된 영역이 생기면 구간 그림이 나옵니다.</div>';
    var h = adv.nxRange, m = adv.moRange, svg = '';
    [0, 25, 50, 75, 100].forEach(function (v) {
      var x = 52 + v * 3, y = 25 + v * 1.8;
      svg += '<path d="M' + x + ',25V205 M52,' + y + 'H352" stroke="#dce3ec" fill="none"/>' +
        '<text x="' + x + '" y="224" text-anchor="middle">' + v + '</text><text x="42" y="' + (y + 4) + '" text-anchor="end">' + v + '</text>';
    });
    var label = adv.commonAreas.join(', ') + ' 참고 구간: 내신 상위 ' + adviceRange(h) + ', 모의 상위 ' + adviceRange(m);
    return '<svg id="adviceMap" viewBox="0 0 400 265" role="img" aria-label="' + esc(label) + '"><title>' + esc(label) + '</title>' + svg +
      '<rect x="' + (52 + h[0] * 3) + '" y="' + (25 + m[0] * 1.8) + '" width="' + Math.max(1.5, (h[1] - h[0]) * 3) + '" height="' + Math.max(1.5, (m[1] - m[0]) * 1.8) + '" fill="#bed1e9" fill-opacity=".7" stroke="#3b5f87" stroke-width="2"/>' +
      '<text x="202" y="250" text-anchor="middle">내신 상위 비율 (%)</text><text transform="translate(15 115) rotate(-90)" text-anchor="middle">모의 상위 비율 (%)</text></svg>' +
      '<p class="small mut advice-caption">' + esc(adv.commonAreas.join(', ') + ' 기준 / 점이 아닌 등급 구간의 범위입니다. 수치가 작을수록 상위입니다.') + '</p>';
  }
  function advicePanel(adv, saved) {
    return '<section id="draftAdvice" class="draft-sum advice"><b>전형 방향 검토</b> <span class="badge gray">' + esc(adv.verdict) + '</span>' +
      '<p class="small">' + esc(adv.note) + '</p>' +
      '<div class="advice-overview"><span>내신 상위 <b>' + esc(adviceRange(adv.nxRange)) + '</b>' + (adv.scale ? ' <small>(' + adv.scale + '등급제 추정)</small>' : '') + '</span>' +
      '<span>모의 상위 <b>' + esc(adviceRange(adv.moRange)) + '</b></span></div>' +
      adviceMap(adv) +
      '<div class="advice-areas">' + adv.areas.map(function (a) {
        return '<div class="advice-area"><b>' + esc(a.name) + '</b><span>내신 ' + esc(adviceRange(a.nxRange)) + ' / ' + a.nxSamples + '학기<br>모의 ' + esc(adviceRange(a.moRange)) + ' / ' + a.moSamples + '회</span><span class="small mut">' + esc(a.verdict) + '</span></div>';
      }).join('') + '</div>' +
      '<p class="small">영어 / 한국사 모의 등급: ' + (adv.absolute.length ? adv.absolute.map(function (r) { return esc(r.subject + ' ' + r.rank + '등급 (' + r.label + ')'); }).join(' / ') : '미입력') + '<br><span class="mut">절대평가 등급은 위 상위 비율 계산에 넣지 않습니다.</span></p>' +
      '<div class="advice-reviews">' + adv.reviews.map(function (r) {
        return '<div class="advice-review"><div><b>' + esc(r.label) + '</b> <span class="badge' + (r.status === '검토' ? '' : ' gray') + '">' + esc(r.status) + '</span></div><p>' + esc(r.reason) + '</p></div>';
      }).join('') + '</div>' +
      '<p class="small mut">' + (saved ? '저장된 선생님 체크를 유지했습니다. 위 계산은 현재 성적 기준이므로, 기존 선택과 초안을 함께 살펴보세요.' : '조건이 확인된 검토 항목만 아래에 미리 체크했습니다. 상담 내용에 맞게 바꿔 주세요.') + '</p>' +
      '<details class="advice-notes"><summary>계산에 쓴 자료와 해석 범위</summary><p>내신: ' + esc(adv.nxExams.join(' / ') || '미입력') + '<br>모의: ' + esc(adv.moExams.join(' / ') || '미입력') + '</p><ul>' + adv.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></details></section>';
  }
  function draftPanel(rec) {
    var adv = draftAdvice();
    var on = {}; draftChecked(rec).forEach(function (id) { on[id] = 1; });
    var sm = ConsultDraft.summary(STU.scores || []);
    var sum = [sm.lastRaw ? '최근 내신 ' + sm.lastRaw.raw + '점(' + sm.lastRaw.grade + '학년 ' + sm.lastRaw.term + ')' : '',
      sm.lastSem ? '확정 등급 ' + sm.lastSem.rank + '등급' : '', sm.lastMock ? '모의 ' + sm.lastMock.rank + '등급(' + sm.lastMock.term + ')' : '',
      sm.trend ? ({ up: '상승세', down: '하락', flat: '정체' })[sm.trend] : ''].filter(Boolean).join(' / ');
    return '<div class="draftbox"><div class="draft-head"><b>체크로 리포트 의견 만들기</b>' +
      '<span class="small mut">해당하는 것만 체크하고 <b>초안 채우기</b>를 누르면 아래 칸이 문단으로 채워집니다. 채운 뒤 자유롭게 고치세요.</span></div>' +
      '<div class="small draft-sum">자동 성적 요약: ' + (sum ? esc(sum) : '<span class="mut">학생이 넣은 국어 성적이 아직 없어요</span>') + '</div>' +
      advicePanel(adv, !!rec.id) +
      ConsultDraft.GROUPS.map(function (g) {
        var n = g.items.filter(function (it) { return on[it.id]; }).length;
        return '<details class="draft-g"' + (n || g.id === 'str' || g.id === 'grw' ? ' open' : '') + '><summary>' + esc(g.title) + (n ? ' <span class="badge">' + n + '</span>' : '') + ' <span class="small mut">' + esc(g.hint) + '</span></summary><div class="draft-items">' +
          g.items.map(function (it) {
            return '<label class="chk' + (on[it.id] ? ' on' : '') + '"><input type="checkbox" data-dk="' + it.id + '"' + (on[it.id] ? ' checked' : '') + '>' + esc(it.label) + '</label>';
          }).join('') + '</div></details>';
      }).join('') +
      '<div class="row" style="margin-top:10px"><button type="button" class="btn pri" id="dFill">체크로 초안 채우기</button><span class="small mut">체크 상태는 <b>저장</b>을 누르면 함께 저장됩니다.</span></div></div>';
  }
  function draftIds() { var ids = []; document.querySelectorAll('[data-dk]').forEach(function (c) { if (c.checked) ids.push(c.dataset.dk); }); return ids; }
  function bindDraft() {
    document.querySelectorAll('[data-dk]').forEach(function (c) { c.onchange = function () { c.closest('.chk').classList.toggle('on', c.checked); }; });
    if (!$('dFill')) return;
    $('dFill').onclick = function () {
      var ids = draftIds();
      var r = ConsultDraft.compose(STU.student, STU.scores || [], ids, { year: STU.current && STU.current.year });
      var map = { position: r.position, trend: r.trend, direction: r.direction, opinion: r.opinion, recommend: r.recommend };
      if (!$('r_admissionReason').value.trim()) map.admissionReason = r.advice.reviews.filter(function (v) { return v.status === '검토' && ids.indexOf('stg_' + v.id) >= 0; }).map(function (v) { return v.label + ': ' + v.reason; }).join('\n');
      var filled = Object.keys(map).filter(function (k) { return map[k] && $('r_' + k).value.trim() && $('r_' + k).value.trim() !== map[k]; });
      if (filled.length && !confirm('이미 적힌 칸(' + filled.length + '개)을 체크로 만든 초안으로 바꿀까요?')) return;
      Object.keys(map).forEach(function (k) { if (map[k]) $('r_' + k).value = map[k]; });
      toast('초안을 채웠어요. 읽어 보고 고친 뒤 저장해 주세요.');
    };
  }

  function recordFields() {
    var o = {}; ['title', 'position', 'trend', 'univReach', 'univFit', 'univSafe', 'direction', 'opinion', 'recommend'].forEach(function (k) { o[k] = $('r_' + k).value; });
    var rec = (STU.records || []).filter(function (r) { return r.id === REC_ID; })[0] || {};
    o.reportDetails = ParentReport.recordDetails(rec, draftIds(), $('r_admissionReason').value);
    return o;
  }
  function bindConsult(rec) {
    var sid = STU.student.id, session = SESSION;
    function activeConsult() { return session === SESSION && STU && STU.student.id === sid; }
    bindDraft();
    $('cSaveInfo').onclick = function () {
      call('adminStudentPatch', { studentId: sid, parentPhone: $('cParent').value, memo: $('cMemo').value, deepAdmin: $('cDeepAdmin').checked })
        .then(function (v) { STU = v; toast('저장했어요.'); refreshAll(); }).catch(function () { });
    };
    $('cDeepAdmin').onchange = function () { $('cSaveInfo').click(); };
    if ($('cResetPw')) $('cResetPw').onclick = function () {
      if (!confirm(STU.student.name + ' 학생의 비밀번호를 초기화할까요?\n학생은 다음에 들어올 때 문자 인증번호를 받아 새 비밀번호를 정합니다.')) return;
      call('adminResetPassword', { studentId: sid }).then(function (v) { STU = v; rConsult(); refreshAll(); toast('초기화했어요.'); }).catch(function () { });
    };
    $('cDelStu').onclick = function () {
      if (!confirm(STU.student.name + ' 학생의 예약·성적·상담 기록을 모두 지웁니다. 되돌릴 수 없습니다. 계속할까요?')) return;
      call('adminDeleteStudent', { studentId: sid }).then(function (d) { STU = null; $('tabConsult').classList.add('hidden'); setData(d); setTab('students'); toast('삭제했어요.'); }).catch(function () { });
    };
    var root = $('tab-consult');
    root.querySelectorAll('[data-aedit]').forEach(function (b) {
      b.onclick = function () { var e = UI.groupExams(STU.scores).filter(function (x) { return x.examKey === b.dataset.aedit; })[0]; AEXAM = aNew(e.kind, e); rConsult(); };
    });
    root.querySelectorAll('[data-adel]').forEach(function (b) {
      b.onclick = function () { if (confirm('이 시험 성적을 지울까요?')) call('adminDeleteExam', { studentId: sid, examKey: b.dataset.adel }).then(function (v) { STU = v; rConsult(); }).catch(function () { }); };
    });
    $('aKind').onchange = function () { AEXAM = aNew(this.value); rConsult(); };
    $('aGrade').onchange = function () { AEXAM.grade = this.value; };
    $('aTerm').onchange = function () { AEXAM.term = this.value; };
    root.querySelectorAll('[data-ai]').forEach(function (i) { i.oninput = function () { AEXAM.rows[+i.dataset.ai][i.dataset.ak] = i.value; }; });
    $('aRow').onclick = function () { AEXAM.rows.push({ subject: '', raw: '', rank: '', x: '' }); rConsult(); };
    $('aPhoto').onchange = function () {
      var f = this.files && this.files[0]; if (!f) return;
      $('aOcrBox').innerHTML = '<div class="empty">사진을 읽는 중이에요. 10~30초쯤 걸려요…</div>';
      UI.readImage(f).then(function (img) {
        if (!activeConsult()) return;
        return call('adminOcr', { image: img.data, mediaType: img.mediaType });
      }).then(function (r) {
        if (!activeConsult() || !r) return;
        A_OCR = r; showAOcr();
      }).catch(function () { if (activeConsult() && $('aOcrBox')) $('aOcrBox').innerHTML = ''; });
      this.value = '';
    };
    if (A_OCR) showAOcr();
    function showAOcr() {
      UI.ocrReview('aOcrBox', A_OCR, (STU.scores || []).map(function (r) { return r.examKey; }), function (list) {
        return UI.saveSeq(list, function (e) { return call('adminSaveExam', Object.assign({ studentId: sid }, e)); })
          .then(function (v) { A_OCR = null; if (v) STU = v; rConsult(); });
      }, function () { A_OCR = null; });
    }
    $('aSave').onclick = function () {
      var mo = AEXAM.kind === '모의';
      call('adminSaveExam', { studentId: sid, kind: AEXAM.kind, grade: AEXAM.grade, term: AEXAM.term,
        rows: AEXAM.rows.map(function (r) { return { subject: r.subject, raw: r.raw, rank: r.rank, percentile: mo ? r.x : '', avg: mo ? '' : r.x }; }) })
        .then(function (v) { STU = v; AEXAM = null; rConsult(); toast('성적을 저장했어요.'); }).catch(function () { });
    };

    $('cToLine').onclick = function () { downloadLine(STU); };
    $('rLinePaste').onclick = function () {
      var fill = function (t) {
        if (!activeConsult()) return;
        var got = parseLine(t);
        if (!got) { toast('대학라인상담에서 복사한 내용이 아닙니다. 라인상담의 ‘보고서용 복사’를 먼저 눌러 주세요.', true); return; }
        var had = ['univReach', 'univFit', 'univSafe'].some(function (k) { return $('r_' + k).value.trim(); });
        if (had && !confirm('지금 적힌 상향·적정·안정 칸을 라인상담 결과로 바꿀까요?')) return;
        ['univReach', 'univFit', 'univSafe'].forEach(function (k) { $('r_' + k).value = got[k]; });
        toast('붙여 넣었어요. 확인한 뒤 저장을 눌러 주세요.');
      };
      var ask = function () { if (!activeConsult()) return; var t = prompt('대학라인상담에서 복사한 내용을 여기에 붙여 넣어 주세요 (Ctrl+V).'); if (t) fill(t); };
      if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (t) { if (parseLine(t)) fill(t); else ask(); }).catch(ask);
      else ask();
    };
    $('rSel').onchange = function () { REC_ID = this.value || null; rConsult(); };
    $('rSave').onclick = function () {
      var fields; try { fields = recordFields(); } catch (e) { toast(e.message, true); return; }
      call('adminSaveRecord', Object.assign({ studentId: sid, recordId: REC_ID, bookingId: STU.booking ? STU.booking.id : '' }, fields))
        .then(function (v) { STU = v; REC_ID = v.recordId; rConsult(); toast('상담 기록을 저장했어요.'); refreshAll(); }).catch(function () { });
    };
    $('rView').onclick = function () { var q = 't=' + rec.token + (API.demo ? '&demo=1' : ''); window.open(window.__PAGE_URL ? window.__PAGE_URL('report', q) : 'report.html?' + q, '_blank'); };
    $('rMsg').onclick = function () {
      call('adminSendReport', { recordId: REC_ID, preview: true }).then(function (v) {
        if (!activeConsult()) return;
        $('rMsgBox').innerHTML = '<pre class="msg" id="rMsgTxt">' + esc(v.preview) + '</pre><button class="btn sm" id="rCopy">문구 복사 (메이크에듀용)</button>';
        $('rCopy').onclick = function () {
          var t = v.preview;
          (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { if (activeConsult()) toast('복사했어요.'); }).catch(function () {
            if (!activeConsult() || !$('rMsgTxt')) return;
            var r = document.createRange(); r.selectNode($('rMsgTxt')); getSelection().removeAllRanges(); getSelection().addRange(r); toast('Ctrl+C 로 복사해 주세요.');
          });
        };
      }).catch(function () { });
    };
    $('rSend').onclick = function () {
      if (notifyMode() !== 'on' && notifyMode() !== 'test') return;
      var expectedNotifyMode = notifyMode(), toStudent = $('rToStu').checked;
      var fields; try { fields = recordFields(); } catch (e) { toast(e.message, true); return; }
      var to = UI.phoneFmt(STU.student.parentPhone) || '(학부모 번호 없음)';
      var sendQuestion = notifyMode() === 'test' ? '보고서 발송을 시험할까요? 실제 문자는 나가지 않습니다.' : '보고서 링크를 학부모(' + to + ')' + ($('rToStu').checked ? '와 학생' : '') + '에게 보낼까요?';
      if (!confirm(sendQuestion + '\n저장하지 않은 수정 내용은 먼저 저장됩니다.')) return;
      call('adminSaveRecord', Object.assign({ studentId: sid, recordId: REC_ID }, fields)).then(function (v) {
        REC_ID = v.recordId;
        return call('adminSendReport', { recordId: REC_ID, toStudent: toStudent, expectedNotifyMode: expectedNotifyMode });
      }).then(function (v) {
        STU = v; rConsult(); refreshAll();
        var r = v.sendResults || [];
        toast(r.map(function (x) { return UI.phoneFmt(x.to) + ' ' + x.result + (x.error ? '(' + x.error + ')' : ''); }).join(', '), r.some(function (x) { return x.result === '실패'; }));
      }).catch(function (e) { if (e.code === 'MODE_CHANGED') refreshAll(); });
    };
  }
  function refreshAll() { call('adminAll').then(function (d) { D = d; renderAll(); }).catch(function () { }); }

  // ───────── 발송 기록 ─────────
  function rLogs() {
    var K = { book: '예약 확정', change: '시간 변경', cancel: '예약 취소', remind: '당일 알림', report: '보고서(학부모)', update: '성적 입력 안내', auth: '인증번호' };
    var mode = D.settings.notifyMode;
    var h = '<div class="card"><h2>발송 기록</h2>' +
      (mode !== 'on' ? '<div class="note amb">지금은 발송 모드가 <b>' + (mode === 'off' ? '끔' : '테스트') + '</b>이라 실제 문자는 나가지 않고 기록만 남습니다. 설정 탭에서 바꿀 수 있어요.</div>' : '') +
      '<div class="tbl-wrap"><table class="t"><tr><th>시각</th><th>종류</th><th>학생</th><th>번호</th><th>결과</th><th>내용</th></tr>' +
      (D.logs.length ? D.logs.map(function (l) {
        var cls = l.result === '발송' ? '' : l.result === '실패' ? 'red' : 'gray';
        var base = String(l.kind).split('-');
        return '<tr><td class="small" style="white-space:nowrap">' + esc(l.ts) + '</td><td class="small">' + esc((K[base[0]] || base[0]) + (base[1] ? '·' + base[1] : '')) + '</td><td>' + esc(l.name) + '</td><td class="small">' + UI.phoneFmt(l.to) + '</td>' +
          '<td><span class="badge ' + cls + '">' + esc(l.result) + '</span>' + (l.error ? '<div class="small mut">' + esc(l.error) + '</div>' : '') + '</td>' +
          '<td class="small"><details><summary>보기</summary><pre class="msg">' + esc(l.text) + '</pre></details></td></tr>';
      }).join('') : '<tr><td colspan="6" class="empty">기록이 없습니다.</td></tr>') + '</table></div></div>';
    $('tab-logs').innerHTML = h;
  }

  // ───────── 설정 ─────────
  var SET_FIELDS = [
    ['academyName', '학원 이름'], ['teacher', '선생님 이름'], ['examLabel', '이번 상담 이름 (예: 2학기 기말고사)'],
    ['schools', '학교 목록 (쉼표로 구분)'], ['quickFormUrl', '간이 분석 설문 주소'], ['deepFormUrl', '심층 분석 설문 주소'],
    ['siteUrl', '학생용 사이트 주소 (문자에 들어갈 링크)'],
    ['quickResponseSheetId', '간이 분석 응답 스프레드시트 ID (자동 확인용, 비우면 학생 체크만 사용)'],
    ['deepResponseSheetId', '심층 분석 응답 스프레드시트 ID (자동 확인용)'],
    ['slotMinutes', '상담 1회 길이(분)'], ['bookCutoffMinutes', '예약 마감: 상담 시작 몇 분 전까지'], ['changeCutoffHours', '변경·취소 마감: 상담 몇 시간 전까지'],
    ['reminderHour', '당일 알림 보내는 시각(시, 트리거 재등록 필요)'],
    ['currentTerm', '이번 상담 대상 시험 (1학기 중간 / 1학기 기말 / 2학기 중간 / 2학기 기말)'],
    ['requireCurrentScore', '이번 시험 국어 점수를 넣어야 예약 가능 (Y / N)'],
    ['schoolYear', '학년도 (비우면 자동: 3월 기준)'],
    ['rosterTeacher', '명단 가져올 때 기본 담임강사 (메이크에듀 표기, 예: 윤은규)'],
    ['noticeText', '심층 분석 미제출 안내 문구', 1], ['reportClosing', '보고서·발송 문자 끝 안내 문구', 1]
  ];
  function rSettings() {
    var s = D.settings;
    var h = '<div class="card"><h2>설정</h2>' +
      '<label class="f">발송 모드</label><div class="seg" id="setMode">' +
      [['off', '끔'], ['test', '테스트 (기록만)'], ['on', '실제 발송']].map(function (m) { return '<button data-v="' + m[0] + '"' + (s.notifyMode === m[0] ? ' class="on"' : '') + '>' + m[1] + '</button>'; }).join('') + '</div>' +
      '<label class="agree" style="margin-top:10px"><input type="checkbox" id="setParentBook"' + (s.notifyParentOnBook === 'Y' ? ' checked' : '') + '> 예약 확정·변경 문자를 학부모에게도 보내기</label>' +
      SET_FIELDS.map(function (f) {
        return '<label class="f">' + f[1] + '</label>' + (f[2] ? '<textarea data-set="' + f[0] + '">' + esc(s[f[0]]) + '</textarea>' : '<input type="text" data-set="' + f[0] + '" value="' + esc(s[f[0]]) + '">');
      }).join('') +
      '<div style="height:12px"></div><button class="btn pri block" id="setSave">설정 저장</button></div>';
    $('tab-settings').innerHTML = h;
    var mode = s.notifyMode;
    document.querySelectorAll('#setMode button').forEach(function (b) { b.onclick = function () { mode = b.dataset.v; document.querySelectorAll('#setMode button').forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
    $('setSave').onclick = function () {
      var vals = { notifyMode: mode, notifyParentOnBook: $('setParentBook').checked ? 'Y' : 'N' };
      document.querySelectorAll('[data-set]').forEach(function (i) { vals[i.dataset.set] = i.value; });
      if (mode === 'on' && s.notifyMode !== 'on' && !confirm('실제 발송으로 바꾸면 이후 예약·변경·알림 문자가 학생에게 실제로 나갑니다. 바꿀까요?')) return;
      call('adminSaveSettings', { values: vals }).then(function (d) { setData(d); toast('설정을 저장했어요.'); }).catch(function () { });
    };
  }

  init();
})();

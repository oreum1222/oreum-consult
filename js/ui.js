/* 공용 화면 도구: 토스트, 이스케이프, 성적 정리·그래프 */
(function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function br(s) { return esc(s).replace(/\n/g, '<br>'); }
  var tt = null;
  function toast(msg, isErr) {
    var el = document.getElementById('toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
    el.textContent = msg; el.className = 'show' + (isErr ? ' err' : '');
    clearTimeout(tt); tt = setTimeout(function () { el.className = ''; }, isErr ? 4200 : 2400);
  }
  function phoneFmt(p) {
    var d = String(p || '').replace(/[^0-9]/g, '');
    if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
    if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    return d;
  }

  var TERMS = CORE.TERMS;
  function examOrder(kind, grade, term) {
    var list = TERMS[kind] || [];
    var i = list.indexOf(term); if (i < 0) i = 50;
    return (+grade || 0) * 100 + i;
  }
  function examShort(kind, grade, term) {
    if (kind === '내신') {
      var m = /([12])학기\s*(중간|기말|종합)/.exec(term);
      return m ? grade + '-' + m[1] + ' ' + m[2] : grade + '학년 ' + term;
    }
    return '고' + grade + ' ' + term;
  }
  // scores 행들 → [{examKey, kind, grade, term, label, rows:[...]}] 시간순
  function groupExams(scores, kind) {
    var map = {}, list = [];
    (scores || []).forEach(function (r) {
      if (kind && r.kind !== kind) return;
      if (!map[r.examKey]) { map[r.examKey] = { examKey: r.examKey, kind: r.kind, grade: r.grade, term: r.term, label: examShort(r.kind, r.grade, r.term), rows: [] }; list.push(map[r.examKey]); }
      map[r.examKey].rows.push(r);
    });
    list.sort(function (a, b) { return examOrder(a.kind, a.grade, a.term) - examOrder(b.kind, b.grade, b.term); });
    return list;
  }

  var PALETTE = ['#1e2940', '#598cc7', '#6f92a8', '#a36770', '#7e749c', '#527f84', '#a08057', '#9b7192'];
  var charts = {};
  function scoreNumber(value, metric) {
    if ((typeof value !== 'string' && typeof value !== 'number') || String(value).trim() === '') return null;
    var n = Number(value);
    if (!isFinite(n) || (metric === 'rank' && (n % 1 !== 0 || n < 1 || n > 9))) return null;
    return n;
  }
  // 과목마다 서로 다른 시험의 유효한 값만 셉니다. 여러 과목의 한 번씩 입력을 이력으로 합치지 않습니다.
  function historyState(exams, opts) {
    opts = opts || {};
    var metric = opts.metric || 'rank', subjects = Object.create(null), order = [];
    (exams || []).forEach(function (e) {
      var key = e.examKey || [e.kind, e.year, e.grade, e.term].join('|');
      var label = e.grade && e.term ? e.grade + '학년 ' + e.term : String(e.label || '');
      (e.rows || []).forEach(function (r) {
        var subject = String(r.subject || '').trim(), value = scoreNumber(r[metric], metric);
        if (!subject || value === null || (opts.filter && !opts.filter(subject))) return;
        if (!subjects[subject]) { subjects[subject] = { subject: subject, points: [], exams: Object.create(null) }; order.push(subject); }
        var series = subjects[subject];
        if (series.exams[key]) return;
        series.exams[key] = true; series.points.push({ value: value, label: label, examKey: key });
      });
    });
    var series = order.map(function (name) { return { subject: name, points: subjects[name].points, count: subjects[name].points.length }; });
    return { series: series,
      trendSubjects: series.filter(function (s) { return s.count >= 2; }).map(function (s) { return s.subject; }),
      singleSubjects: series.filter(function (s) { return s.count === 1; }).map(function (s) { return s.subject; }) };
  }
  function drawTrend(canvasId, scores, kind, opts) {
    opts = opts || {};
    var el = document.getElementById(canvasId); if (!el || !window.Chart) return false;
    if (charts[canvasId]) { charts[canvasId].destroy(); delete charts[canvasId]; }
    var exams = opts.exams || groupExams(scores, kind);
    if (!exams.length) return false;
    var subjects = [];
    exams.forEach(function (e) { e.rows.forEach(function (r) { if (subjects.indexOf(r.subject) < 0 && (!opts.filter || opts.filter(r.subject))) subjects.push(r.subject); }); });
    if (!subjects.length) return false;
    subjects.sort(function (a, b) { return a === '국어' ? -1 : b === '국어' ? 1 : 0; });
    var metric = opts.metric || 'rank';
    var maxRank = 1;
    var sets = subjects.map(function (sub, i) {
      var data = exams.map(function (e) {
        var r = e.rows.filter(function (x) { return x.subject === sub; })[0];
        var v = opts.strictValues ? (r ? scoreNumber(r[metric], metric) : null) : (r ? parseFloat(r[metric]) : NaN);
        if (metric === 'rank' && v !== null && !isNaN(v)) maxRank = Math.max(maxRank, v);
        return v === null || isNaN(v) ? null : v;
      });
      return { label: sub, data: data, borderColor: PALETTE[i % PALETTE.length], backgroundColor: PALETTE[i % PALETTE.length],
        borderWidth: sub === '국어' ? 3 : 1.6, pointRadius: sub === '국어' ? 4 : 3, tension: 0, spanGaps: opts.spanGaps === undefined ? true : !!opts.spanGaps };
    });
    var y = metric === 'rank'
      ? { reverse: true, min: 1, max: Math.max(5, Math.ceil(maxRank)), ticks: { stepSize: 1, callback: function (v) { return v + '등급'; } } }
      : { suggestedMin: 40, suggestedMax: 100 };
    charts[canvasId] = new Chart(el, {
      type: 'line',
      data: { labels: exams.map(function (e) { return e.label; }), datasets: sets },
      options: {
        responsive: true, maintainAspectRatio: false, animation: opts.animate === false ? false : { duration: 300 },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, boxHeight: 10, font: { size: 12 } } } },
        scales: { y: y, x: { ticks: { font: { size: 11 } } } }
      }
    });
    return true;
  }

  // ── 과목 묶음 선택 그래프 ──
  var GROUPS = ['국어', '수학', '영어', '한국사', '탐구', '기타'];
  function subjectGroup(name) {
    var n = String(name || '').replace(/\s/g, '');
    if (/한국사/.test(n)) return '한국사';
    if (/영어|영미|영문|영작|영독/.test(n)) return '영어';
    if (n === '고전과윤리') return '탐구';
    if (/국어|문학|독서|화법|작문|언어|매체|고전/.test(n)) return '국어';
    if (/수학|미적|확률|통계|기하|대수|미분|적분/.test(n)) return '수학';
    if (/탐구|사회|과학|물리|화학|생명|생물|지구|윤리|지리|역사|경제|정치|법|세계사|동아시아|문화|탐색/.test(n)) return '탐구';
    return '기타';
  }
  var SEL_KEY = 'oreumTrendGroups', SEL = null;
  function selGroups() {
    if (SEL) return SEL;
    try { SEL = JSON.parse(localStorage.getItem(SEL_KEY) || 'null'); } catch (e) { SEL = null; }
    if (!SEL || !SEL.length) SEL = ['국어'];
    return SEL;
  }
  // 그래프에 올릴 시험 고르기
  //  mode 'rank' (내신): 석차등급은 학기 단위로만 나오므로 학기마다 한 점. '종합'(학기말) 우선, 없으면 등급이 적힌 기말
  //  mode 'raw'  (내신): 중간·기말 시험마다 한 점. 그 학기에 중간·기말이 없으면 학기 종합 원점수
  //  모의고사: 시험마다 한 점
  function pickExams(scores, kind, mode, strictValues) {
    var all = groupExams(scores, kind);
    var metric = mode === 'raw' ? 'raw' : 'rank';
    var has = function (e) { return e.rows.some(function (r) { return strictValues ? scoreNumber(r[metric], metric) !== null : String(r[metric] || '').trim() !== ''; }); };
    if (kind !== '내신') return all.filter(has);
    var sem = function (e) { var m = /([12])학기/.exec(e.term); return e.grade + '-' + (m ? m[1] : '?'); };
    var bySem = {}, order = [];
    all.forEach(function (e) { var k = sem(e); if (!bySem[k]) { bySem[k] = []; order.push(k); } bySem[k].push(e); });
    var out = [];
    order.forEach(function (k) {
      var list = bySem[k];
      var total = list.filter(function (e) { return /종합/.test(e.term) && has(e); })[0];
      var tests = list.filter(function (e) { return /중간|기말/.test(e.term) && has(e); });
      if (mode === 'raw') {
        if (tests.length) tests.forEach(function (e) { out.push(e); });
        else if (total) out.push(total);
      } else {
        var pick = total || tests.filter(function (e) { return /기말/.test(e.term); })[0];
        if (pick) out.push({ examKey: pick.examKey, kind: pick.kind, grade: pick.grade, term: pick.term, label: k, rows: pick.rows });
      }
    });
    return out;
  }
  var BLOCKS = {};
  // box 안에 [과목 칩 + 그래프]를 그림. 칩 선택은 같은 화면의 모든 그래프에 함께 적용됨
  function trendBlock(boxId, scores, kind, opts) {
    BLOCKS[boxId] = { scores: scores, kind: kind, opts: opts || {} };
    drawBlock(boxId);
  }
  function drawBlock(boxId) {
    var b = BLOCKS[boxId], box = document.getElementById(boxId); if (!b || !box) return;
    var mode = b.opts.mode || 'rank', metric = mode === 'raw' ? 'raw' : 'rank';
    var cid = boxId + '_c';
    // 새 자료가 비었거나 과목 선택으로 차트가 사라져도 과거 인스턴스는 남기지 않습니다.
    if (b.opts.requireHistory && charts[cid]) { charts[cid].destroy(); delete charts[cid]; }
    var exams = pickExams(b.scores, b.kind, mode, !!b.opts.requireHistory);
    var present = [];
    exams.forEach(function (e) { e.rows.forEach(function (r) { if (b.opts.requireHistory ? scoreNumber(r[metric], metric) === null : String(r[metric] || '').trim() === '') return; var g = subjectGroup(r.subject); if (present.indexOf(g) < 0) present.push(g); }); });
    present.sort(function (x, y) { return GROUPS.indexOf(x) - GROUPS.indexOf(y); });
    if (!present.length) { box.innerHTML = '<div class="empty">' + (b.opts.emptyText || '아직 입력한 성적이 없어요.') + '</div>'; return; }
    var sel = selGroups().filter(function (g) { return present.indexOf(g) >= 0; });
    if (!sel.length) sel = [present[0]];
    var selected = function (sub) { return sel.indexOf(subjectGroup(sub)) >= 0; };
    var history = b.opts.requireHistory ? historyState(exams, { metric: metric, filter: selected }) : null;
    var showChart = !history || history.trendSubjects.length > 0;
    var singles = history ? history.series.filter(function (s) { return s.count === 1; }).map(function (s) {
      var p = s.points[0], message = b.kind === '모의' ? '이전 모의고사 성적을 입력하지 않았습니다.' : (metric === 'raw' ? '이전 시험 성적을 입력하지 않았습니다.' : '이전 학기 성적을 입력하지 않았습니다.');
      return '<div class="score-once" role="note"><div class="score-once-current"><b class="score-once-subject">' + esc(s.subject) + '</b>' +
        '<strong class="score-once-value">' + esc(p.value) + (metric === 'raw' ? '점' : '등급') + '</strong><span class="score-once-label">' + esc(p.label) + '</span></div>' +
        '<p class="score-once-note">' + message + '</p></div>';
    }).join('') : '';
    box.innerHTML = (b.opts.noChips ? '' : '<div class="seg chips">' + present.map(function (g) {
      return '<button type="button" data-g="' + g + '"' + (sel.indexOf(g) >= 0 ? ' class="on"' : '') + '>' + g + '</button>';
    }).join('') + '</div>') + (showChart ? '<div class="chart-box"><canvas id="' + cid + '"></canvas></div>' : '') + singles;
    box.querySelectorAll('[data-g]').forEach(function (btn) {
      btn.onclick = function () {
        var cur = selGroups().slice(), g = btn.dataset.g, i = cur.indexOf(g);
        if (i >= 0) { if (cur.filter(function (x) { return present.indexOf(x) >= 0; }).length > 1) cur.splice(i, 1); } else cur.push(g);
        SEL = cur; try { localStorage.setItem(SEL_KEY, JSON.stringify(cur)); } catch (e) { }
        Object.keys(BLOCKS).forEach(drawBlock);
      };
    });
    if (showChart) drawTrend(cid, b.scores, b.kind, { exams: exams, metric: metric, animate: b.opts.animate,
      strictValues: !!b.opts.requireHistory, spanGaps: b.opts.requireHistory ? false : undefined,
      filter: function (sub) { return selected(sub) && (!history || history.trendSubjects.indexOf(String(sub).trim()) >= 0); } });
  }

  // ── 사진 인식 결과 확인 패널 ──
  // result: {exams:[{kind,grade,term,subjects:[...]}], note}, existing: 이미 저장된 examKey 목록
  // onSave(exams) → Promise (선택된 시험들을 차례로 저장)
  function ocrReview(boxId, result, existing, onSave, onClose) {
    var box = document.getElementById(boxId); if (!box) return;
    var exams = (result.exams || []).map(function (e) {
      var kind = e.kind === '모의' ? '모의' : '내신';
      return { on: true, kind: kind, grade: /^[123]$/.test(e.grade) ? e.grade : '', term: TERMS[kind].indexOf(e.term) >= 0 ? e.term : '',
        rows: (e.subjects || []).map(function (x) { return { subject: x.subject, raw: x.raw, rank: x.rank, x: kind === '모의' ? x.percentile : x.avg }; }) };
    }).filter(function (e) { return e.rows.length; });
    function draw() {
      if (!exams.length) { box.innerHTML = '<div class="note red">사진에서 성적표를 찾지 못했어요. 표가 잘 보이게 다시 찍거나 직접 입력해 주세요.</div>'; return; }
      box.innerHTML = '<div class="note amb small">사진에서 시험 <b>' + exams.length + '개</b>를 읽었어요. 숫자가 맞는지 확인하고, 틀린 칸은 고친 뒤 저장해 주세요.' + (result.note ? '<br>확인할 점: ' + esc(result.note) : '') + '</div>' +
        exams.map(function (e, i) {
          var key = e.kind + '|' + e.grade + '|' + e.term, dup = e.grade && e.term && existing.indexOf(key) >= 0;
          return '<div class="check-item"><div class="row"><label class="agree" style="align-items:center"><input type="checkbox" data-on="' + i + '"' + (e.on ? ' checked' : '') + '> <span class="badge' + (e.kind === '모의' ? ' blue' : '') + '">' + e.kind + '</span></label>' +
            '<select data-eg="' + i + '" style="width:auto;padding:6px"><option value="">학년</option>' + ['1', '2', '3'].map(function (g) { return '<option value="' + g + '"' + (e.grade === g ? ' selected' : '') + '>' + g + '학년</option>'; }).join('') + '</select>' +
            '<select data-et="' + i + '" style="width:auto;padding:6px"><option value="">시기</option>' + TERMS[e.kind].map(function (t) { return '<option' + (e.term === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select>' +
            (dup ? '<span class="badge amb">이미 있음, 저장하면 바뀜</span>' : '') + '</div>' +
            '<div class="tbl-wrap"><table class="t score-grid"><tr><th>과목</th><th>원점수</th><th>등급</th><th>' + (e.kind === '모의' ? '백분위' : '평균') + '</th></tr>' +
            e.rows.map(function (r, j) {
              return '<tr>' + ['subject', 'raw', 'rank', 'x'].map(function (k) { return '<td><input type="text" data-ri="' + i + '" data-rj="' + j + '" data-rk="' + k + '" value="' + esc(r[k]) + '"' + (k === 'subject' ? '' : ' inputmode="decimal"') + '></td>'; }).join('') + '</tr>';
            }).join('') + '</table></div></div>';
        }).join('') +
        '<div class="row"><button class="btn pri grow" id="' + boxId + '_save">선택한 시험 저장</button><button class="btn" id="' + boxId + '_close">닫기</button></div>';
      box.querySelectorAll('[data-on]').forEach(function (c) { c.onchange = function () { exams[+c.dataset.on].on = c.checked; }; });
      box.querySelectorAll('[data-eg]').forEach(function (c) { c.onchange = function () { exams[+c.dataset.eg].grade = c.value; draw(); }; });
      box.querySelectorAll('[data-et]').forEach(function (c) { c.onchange = function () { exams[+c.dataset.et].term = c.value; draw(); }; });
      box.querySelectorAll('[data-ri]').forEach(function (c) { c.oninput = function () { exams[+c.dataset.ri].rows[+c.dataset.rj][c.dataset.rk] = c.value; }; });
      document.getElementById(boxId + '_close').onclick = function () { box.innerHTML = ''; if (onClose) onClose(); };
      document.getElementById(boxId + '_save').onclick = function () {
        var pick = exams.filter(function (e) { return e.on; });
        if (!pick.length) return toast('저장할 시험을 골라 주세요.', true);
        if (pick.some(function (e) { return !e.grade || !e.term; })) return toast('학년과 시기를 모두 골라 주세요.', true);
        var btn = this; btn.disabled = true;
        onSave(pick.map(function (e) {
          var mo = e.kind === '모의';
          return { kind: e.kind, grade: e.grade, term: e.term, rows: e.rows.map(function (r) { return { subject: r.subject, raw: r.raw, rank: r.rank, percentile: mo ? r.x : '', avg: mo ? '' : r.x }; }) };
        })).then(function () { box.innerHTML = ''; toast(pick.length + '개 시험을 저장했어요.'); if (onClose) onClose(); })
          .catch(function () { btn.disabled = false; });
      };
    }
    draw();
  }
  // 여러 시험을 차례로 저장 (저장 함수는 화면마다 다름)
  function saveSeq(list, fn) {
    return list.reduce(function (p, e) { return p.then(function (last) { return fn(e).then(function (v) { return v || last; }); }); }, Promise.resolve(null));
  }

  // 사진 → 긴 변 1600px JPEG base64 (전송량 줄이기)
  function readImage(file, maxDim) {
    maxDim = maxDim || 1600;
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onerror = function () { reject(new Error('사진을 열지 못했어요.')); };
      fr.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('사진 형식을 읽지 못했어요. JPG나 PNG로 올려 주세요.')); };
        img.onload = function () {
          var k = Math.min(1, maxDim / Math.max(img.width, img.height));
          var c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve({ data: c.toDataURL('image/jpeg', 0.85).split(',')[1], mediaType: 'image/jpeg' });
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  window.UI = { ocrReview: ocrReview, saveSeq: saveSeq, readImage: readImage, trendBlock: trendBlock, pickExams: pickExams, historyState: historyState, subjectGroup: subjectGroup, esc: esc, br: br, toast: toast, phoneFmt: phoneFmt, groupExams: groupExams, drawTrend: drawTrend, examShort: examShort };
})();

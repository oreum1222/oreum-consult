/* 상담 리포트 초안 만들기: 선생님이 체크만 하면 리포트 다섯 칸이 문단으로 채워집니다.
 * 숙제 검사 대시보드 「가정통신문 작성」 탭의 방식(체크 항목마다 문장 조각 → 조립기가 문단으로 잇기)을 진학 상담용으로 옮김.
 * 문체: 학부모에게 말하는 합니다체, 관찰한 사실 → 해석 → 다음 행동. 우열 평가어, 학원의 미래 약속 문구는 쓰지 않음.
 * 이름: 처음만 「성+이름 학생은」, 그 뒤는 「이름 학생」, 「이름이」.
 */
var ConsultDraft = (function () {
  'use strict';

  // ── 체크 항목 사전 ──
  // flow: 주어 없이 쓰는 한 문장 / gist: 문단 맺음에 쓰는 요지 / grow: 보완 항목의 [다만 문장, 앞으로 챙길 지점]
  var GROUPS = [
    { id: 'pos', title: '성적 위치와 흐름', hint: '자동 성적 요약에 덧붙는 문장', items: [
      { id: 'pos_nx_strong', label: '내신은 유지, 모의는 변동', flow: '학교 시험 성적은 비슷한 수준을 유지하고 있고, 모의고사 성적은 시험마다 차이가 있습니다. 모의고사에서는 영역별 오답과 시간 사용을 살펴볼 필요가 있습니다.' },
      { id: 'pos_mo_strong', label: '모의는 유지, 내신은 변동', flow: '모의고사 성적은 비슷한 수준을 유지하고 있고, 학교 시험 성적은 시험마다 차이가 있습니다. 학교 시험에서는 시험 범위 준비와 문항별 오답을 살펴볼 필요가 있습니다.' },
      { id: 'pos_variable', label: '시험별 변동이 큼', flow: '최근 국어 성적은 시험마다 차이가 있습니다. 영역별 오답과 시간 사용을 비교해 차이가 생긴 부분을 살펴볼 필요가 있습니다.' },
      { id: 'pos_up', label: '최근 성적 상승', flow: '최근 시험으로 올수록 국어 점수가 올라가는 흐름이 확인됩니다.' },
      { id: 'pos_flat', label: '최근 변화가 크지 않음', flow: '최근 국어 성적은 비슷한 수준을 보입니다. 반복되는 오답과 풀이 과정을 살펴 공부에서 조정할 부분을 찾을 필요가 있습니다.' },
      { id: 'pos_down', label: '최근 성적 하락', flow: '최근 시험에서 국어 점수가 내려갔습니다. 시험 난도와 영역별 오답, 시간 부족 여부를 나누어 원인을 살펴볼 필요가 있습니다.' }
    ] },
    { id: 'str', title: '국어 강점', hint: '직접 확인한 것만 체크. 종합 의견 첫 문단', items: [
      { id: 'str_lit', label: '문학 작품 해석이 안정적', flow: '문학 작품을 읽을 때 화자와 인물의 처지를 먼저 잡고 읽어서 작품 해석이 안정적입니다.', gist: '작품 해석의 안정감' },
      { id: 'str_read', label: '독서 지문 구조 파악', flow: '독서 지문에서는 문단마다 핵심을 짚으며 글의 구조를 따라가는 습관이 잡혀 있습니다.', gist: '글의 구조를 따라가는 습관' },
      { id: 'str_basis', label: '선지 근거를 지문에서 찾음', flow: '선지를 판단할 때 지문의 표현과 내용에서 근거를 찾아 확인합니다.', gist: '지문에서 근거를 확인하는 습관' },
      { id: 'str_gram', label: '문법 개념을 예문에 적용', flow: '문법 문항에서는 개념을 구별하고 예문에 적용하는 모습이 확인됩니다.', gist: '문법 개념을 예문에 적용하는 힘' },
      { id: 'str_time', label: '시간 안에 풀고 검토', flow: '시험 시간 안에 전 문항을 풀고 검토까지 하고 있습니다.', gist: '시간 안에 풀고 검토하는 습관' },
      { id: 'str_odap', label: '오답 원인을 기록함', flow: '틀린 문제를 다시 풀면서 틀린 이유를 적어 두고 있습니다.', gist: '오답 원인을 기록하는 습관' },
      { id: 'str_hw', label: '과제를 꾸준히 해 옴', flow: '주어진 과제를 꾸준히 해 오고 있습니다.', gist: '과제를 꾸준히 해내는 성실함' },
      { id: 'str_ask', label: '질문을 적극적으로 함', flow: '모르는 부분이 생기면 그냥 넘기지 않고 질문해 해결합니다.', gist: '모르는 것을 질문으로 해결하는 태도' }
    ] },
    { id: 'grw', title: '국어 보완점', hint: '직접 확인한 것만 체크. 종합 의견 「다만」 문단', items: [
      { id: 'grw_readtime', label: '독서 긴 지문에서 시간 소요', grow: ['긴 독서 지문에서 정보를 정리하는 데 시간이 오래 걸리는 경우가 있습니다.', '지문을 읽으며 핵심 정보와 정보 사이의 관계에 표시하는 방법'] },
      { id: 'grw_sci', label: '과학, 기술 지문 개념 파악에 시간 소요', grow: ['과학이나 기술 지문에서 낯선 개념이 나오면 내용을 확인하는 데 시간이 오래 걸립니다.', '개념의 정의와 예시를 구분하고 개념 사이의 관계를 정리하는 연습'] },
      { id: 'grw_bogi', label: '문학 〈보기〉 적용 문항에서 흔들림', grow: ['문학 〈보기〉의 관점을 작품에 적용하는 문항에서 판단이 흔들릴 때가 있습니다.', '〈보기〉의 기준과 작품의 표현을 연결한 뒤 선지를 판단하는 연습'] },
      { id: 'grw_two', label: '선지 두 개에서 흔들림', grow: ['마지막에 남은 선지 두 개 중에서 고를 때 흔들리는 경우가 있습니다.', '두 선지의 차이를 지문 문장과 하나씩 대조하는 방법'] },
      { id: 'grw_gram', label: '문법 개념 혼동', grow: ['비슷한 문법 개념을 구별할 때 아직 헷갈리는 부분이 있습니다.', '헷갈리는 개념을 예문과 함께 짝지어 정리하는 공부'] },
      { id: 'grw_cond', label: '발문 조건을 놓침', grow: ['발문에서 요구하는 조건(적절하지 않은 것, 모두 고르기 등)을 놓쳐 오답을 고른 경우가 있습니다.', '발문의 조건에 표시하고, 답을 고른 뒤 그 조건에 맞는지 다시 확인하는 방법'] },
      { id: 'grw_old', label: '고전 시가, 고전 산문 어휘에 시간 소요', grow: ['고전 시가와 고전 산문에서 낯선 어휘의 뜻을 파악하는 데 시간이 오래 걸립니다.', '자주 나오는 고전 어휘를 작품 속 문장과 함께 익히는 공부'] },
      { id: 'grw_endtime', label: '시험 후반 문항을 끝까지 못 풂', grow: ['제한 시간 안에 시험 후반의 일부 문항을 끝까지 풀지 못한 경우가 있습니다.', '지문별 풀이 시간을 기록하고 막힌 문항을 넘기는 기준을 정해 푸는 연습'] }
    ] },
    { id: 'stg', title: '입시 방향', hint: '실제로 상담한 내용만 체크. 공부 방향 칸', items: [
      { id: 'stg_gyogwa', label: '학생부교과 전형 우선 검토', flow: '학생부교과 전형은 내신 성적과 대학별 반영 교과, 지원 자격을 먼저 확인할 필요가 있습니다.' },
      { id: 'stg_jonghap', label: '학생부종합 전형 병행 검토', flow: '학생부종합 전형의 병행 여부를 검토하려면 교과 성적과 함께 학생부의 수업, 활동 기록을 살펴볼 필요가 있습니다.' },
      { id: 'stg_nonsul', label: '논술 전형 병행 검토', flow: '논술 전형은 준비 의향과 함께 희망 대학의 출제 유형과 수능 최저학력기준, 준비에 필요한 시간을 확인한 뒤 병행 여부를 판단할 필요가 있습니다.' },
      { id: 'stg_jeongsi', label: '정시 우선 검토', flow: '정시는 전체 영역의 모의고사 성적과 대학별 수능 반영 방식을 먼저 확인할 필요가 있습니다.' },
      { id: 'stg_both', label: '수시와 정시 병행 검토', flow: '현재는 수시와 정시를 함께 검토하는 단계입니다. 수시에 합격하면 정시에 지원할 수 없으므로, 수시 지원 대학은 실제로 진학할 의사가 있는 곳으로 정할 필요가 있습니다.' },
      { id: 'stg_choijeo', label: '수능 최저에 맞춘 국어 목표', flow: '희망 전형의 수능 최저학력기준에 맞춰 반영 영역과 등급 조합을 확인하고, 국어에서 필요한 목표 등급을 정할 필요가 있습니다.' },
      { id: 'stg_nochoi', label: '최저 없는 전형도 검토', flow: '수능 최저학력기준이 없는 전형도 함께 검토합니다. 지원 여부는 전형별 평가 방식과 정시 지원 계획을 함께 고려해 정합니다.' },
      { id: 'stg_pending', label: '진학 방향은 자료 확인 뒤 판단', flow: '현재 확인된 자료만으로는 지원 전형의 우선순위를 정하기 어렵습니다. 전체 성적과 희망 대학의 전형 조건을 함께 비교한 뒤 방향을 정할 필요가 있습니다.' },
      { id: 'stg_line', label: '대학라인상담 결과를 붙임', flow: '검토 대상 대학은 현재 성적을 최근 입시 결과와 비교해 상향, 적정, 안정으로 구분했습니다. 이 구분은 상담 시점의 참고 자료이며 합격을 보장하지 않습니다.' }
    ] },
    { id: 'pln', title: '남은 기간 계획', hint: '공부 방향 칸의 학습 계획', items: [
      { id: 'pln_gram', label: '헷갈리는 문법 개념 정리', step: '헷갈리는 문법 개념을 예문과 함께 정리하고 해당 문항에 적용해 봅니다.' },
      { id: 'pln_gichul', label: '평가원 기출 분석', step: '응시할 수능의 출제 범위에 맞는 최근 평가원 기출을 풀고, 정답의 근거와 오답 선지의 판단 기준을 정리합니다.' },
      { id: 'pln_ebs', label: 'EBS 연계 문학 작품 정리', step: '응시할 수능의 EBS 연계 교재에 실린 문학 작품을 읽고 주요 내용과 표현을 정리합니다.' },
      { id: 'pln_mock', label: '주 1회 실전 모의 80분', step: '일주일에 한 번 80분 실전 모의고사를 풀고 시간 사용을 점검합니다.' },
      { id: 'pln_daily', label: '매일 독서 지문 읽기', step: '매일 독서 지문을 읽고 문단별 핵심과 정보 사이의 관계를 정리합니다.' },
      { id: 'pln_accuracy', label: '속도보다 정확한 이해 먼저', step: '당분간은 풀이 시간을 줄이는 연습보다 근거를 설명하며 정확하게 푸는 연습에 집중합니다.' },
      { id: 'pln_odap', label: '주간 오답 점검', step: '한 주에 한 번 오답을 모아 틀린 이유별로 다시 확인합니다.' },
      { id: 'pln_school', label: '학교 시험 범위 정리', step: '다음 학교 시험 범위의 개념과 작품 내용을 정리하고, 확인된 오답 유형을 다시 풉니다.' },
      { id: 'pln_agreed', label: '학생과 함께 정한 계획임', agreed: true }
    ] },
    { id: 'cls', title: '방학 수업, 가정', hint: '방학 수업 칸과 종합 의견 맺음', items: [
      { id: 'cls_gram', label: '추천: 문법 특강', course: '문법 특강' },
      { id: 'cls_read', label: '추천: 독서 심화', course: '독서 심화' },
      { id: 'cls_lit', label: '추천: 문학 연계', course: '문학 연계 정리' },
      { id: 'cls_mock', label: '추천: 실전 모의고사반', course: '실전 모의고사반' },
      { id: 'home_cheer', label: '가정: 실천한 공부 칭찬', home: '가정에서는 실천한 공부를 중심으로 많이 칭찬해 주세요.' },
      { id: 'home_rest', label: '가정: 컨디션 관리', home: '긴 수험 기간인 만큼 가정에서 생활 리듬과 컨디션을 함께 살펴 주시면 큰 힘이 됩니다.' }
    ] }
  ];
  var BY = {}; GROUPS.forEach(function (g) { g.items.forEach(function (it) { it.group = g.id; BY[it.id] = it; }); });

  // ── 글자 도우미 ──
  function hasBatchim(w) { var c = String(w || '').charCodeAt(String(w || '').length - 1); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0; }
  function j(w, a, b) { return w + (hasBatchim(w) ? a : b); }
  function nickOf(name) { name = String(name || '').trim(); return name.length >= 3 ? name.slice(1) : name; }
  function pick(list, seed) { return list[Math.abs(seed) % list.length]; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; } return h; }

  // ── 성적 요약 (학생이 넣은 점수로 자동) ──
  var TERM_ORDER = ['1학기 중간', '1학기 기말', '1학기 종합', '2학기 중간', '2학기 기말', '2학기 종합'];
  var MOCK_ORDER = ['3월', '4월', '5월', '6월', '7월', '9월', '10월', '11월', '수능'];
  function korRows(scores, kind) { return (scores || []).filter(function (r) { return r.kind === kind && String(r.subject).trim() === '국어'; }); }
  function summary(scores) {
    var nx = korRows(scores, '내신'), mo = korRows(scores, '모의');
    var sem = nx.filter(function (r) { return String(r.rank || '').trim() !== '' && /종합|기말/.test(r.term); })
      .sort(function (a, b) { return (a.grade - b.grade) || (TERM_ORDER.indexOf(a.term) - TERM_ORDER.indexOf(b.term)); });
    var bySem = {}; sem.forEach(function (r) { bySem[r.grade + '-' + r.term.charAt(0)] = r; });  // 같은 학기는 종합이 기말을 덮음(정렬 순서)
    var semList = Object.keys(bySem).sort().map(function (k) { return bySem[k]; });
    var raws = nx.filter(function (r) { return String(r.raw || '').trim() !== ''; })
      .sort(function (a, b) { return (a.grade - b.grade) || (TERM_ORDER.indexOf(a.term) - TERM_ORDER.indexOf(b.term)); });
    var mocks = mo.filter(function (r) { return String(r.rank || '').trim() !== ''; })
      .sort(function (a, b) { return (a.grade - b.grade) || (MOCK_ORDER.indexOf(a.term) - MOCK_ORDER.indexOf(b.term)); });
    var lastSem = semList[semList.length - 1], lastRaw = raws[raws.length - 1], lastMock = mocks[mocks.length - 1];
    var trend = null;
    if (raws.length >= 3) {
      var a = +raws[raws.length - 3].raw, c = +raws[raws.length - 1].raw;
      trend = c - a >= 5 ? 'up' : (a - c >= 5 ? 'down' : 'flat');
    }
    return { semList: semList, raws: raws, mocks: mocks, lastSem: lastSem, lastRaw: lastRaw, lastMock: lastMock, trend: trend };
  }
  function summaryText(sm, name) {
    var out = [];
    if (sm.lastRaw) out.push(name + ' 학생의 최근 국어 내신 원점수는 ' + sm.lastRaw.grade + '학년 ' + sm.lastRaw.term + ' ' + sm.lastRaw.raw + '점입니다.');
    if (sm.lastSem) out.push('확정된 내신 국어 등급은 ' + sm.lastSem.grade + '학년 ' + sm.lastSem.term.replace(/ 기말| 종합/, '') + ' 기준 ' + sm.lastSem.rank + '등급입니다.');
    if (sm.lastMock) out.push('모의고사는 ' + sm.lastMock.grade + '학년 ' + sm.lastMock.term + ' 국어 ' + sm.lastMock.rank + '등급' + (sm.lastMock.percentile ? '(백분위 ' + sm.lastMock.percentile + ')' : '') + '입니다.');
    return out.join(' ');
  }
  function trendText(sm) {
    if (sm.raws.length < 2) return '';
    var first = sm.raws[0], last = sm.raws[sm.raws.length - 1];
    var s = '국어 내신 원점수는 ' + first.grade + '학년 ' + first.term + ' ' + first.raw + '점에서 ' + last.grade + '학년 ' + last.term + ' ' + last.raw + '점으로 ' +
      (+last.raw > +first.raw ? '올라왔습니다.' : (+last.raw < +first.raw ? '내려왔습니다.' : '같은 수준을 유지하고 있습니다.'));
    if (sm.mocks.length >= 2) {
      var m0 = sm.mocks[0], m1 = sm.mocks[sm.mocks.length - 1];
      s += ' 모의고사 국어 등급은 ' + m0.grade + '학년 ' + m0.term + ' ' + m0.rank + '등급에서 ' + m1.grade + '학년 ' + m1.term + ' ' + m1.rank + '등급' +
        (+m1.rank < +m0.rank ? '으로 올랐습니다.' : (+m1.rank > +m0.rank ? '으로 내려왔습니다.' : '으로 같습니다.'));
    }
    return s;
  }
  // ── 내신과 모의고사 비교 → 전형 방향 자동 제안 ──
  // 명목상 등급 구간의 양끝을 유지합니다. 학교와 전국의 집단 차이를 보정한 값은 아닙니다.
  var BOUNDS5 = [0, 10, 34, 66, 90, 100], BOUNDS9 = [0, 4, 11, 23, 40, 60, 77, 89, 96, 100];
  var AREAS = ['국어', '수학', '탐구'];
  function present(v) { return v !== null && v !== undefined && String(v).trim() !== ''; }
  function rankRange(rank, scale) {
    var n = +rank, b = scale === 5 ? BOUNDS5 : (scale === 9 ? BOUNDS9 : null);
    return present(rank) && b && isFinite(n) && n % 1 === 0 && n >= 1 && n < b.length ? [b[n - 1], b[n]] : null;
  }
  function meanRange(ranges) {
    if (!ranges.length) return null;
    return [0, 1].map(function (i) { return ranges.reduce(function (sum, r) { return sum + r[i]; }, 0) / ranges.length; });
  }
  function difference(h, m) {
    // 평균의 부동소수점 오차 때문에 정확한 ±5 경계가 뒤집히지 않게 합니다.
    return h && m ? [m[0] - h[1], m[1] - h[0]].map(function (v) { return +v.toFixed(10); }) : null;
  }
  function signal(d) { return !d ? '자료 부족' : (d[0] >= 5 ? '내신 쪽이 앞섬' : (d[1] <= -5 ? '모의 쪽이 앞섬' : '구분 어려움')); }
  function subjectArea(subject) {
    var n = String(subject || '').replace(/\s/g, '');
    // 영어 독해와 작문 / 영미 문학 / 고전과 윤리를 국어로 잘못 묶지 않습니다.
    if (/영어|영미|영문|영작|영독/.test(n)) return '영어';
    if (/한국사/.test(n)) return '한국사';
    if (/^(공통국어[12]?|국어[ⅠⅡⅢIV123]?|문학|독서|화법과작문|언어와매체|독서와작문|화법과언어|매체의사소통|고전읽기|고전문학|주제탐구독서|문학과영상|독서토론과글쓰기|언어생활탐구|실용국어)$/.test(n)) return '국어';
    if (/^(공통수학[12]?|수학[ⅠⅡⅢIV123AB]?|수학과제탐구|경제수학|실용수학|기본수학[12]?|대수|미적분[ⅠⅡI12]?|확률과통계|기하|인공지능수학|직무수학|수학과문화|실용통계)$/.test(n)) return '수학';
    if (/^(탐구[12]?|탐구전체|사회탐구|과학탐구|통합사회[12]?|통합과학[12]?|사회|과학|물리(학)?[ⅠⅡI12]?|화학[ⅠⅡI12]?|생명과학[ⅠⅡI12]?|생물[ⅠⅡI12]?|지구과학[ⅠⅡI12]?|생활과윤리|윤리와사상|현대사회와윤리|윤리문제탐구|고전과윤리|한국지리(탐구)?|세계지리|세계시민과지리|세계사|동아시아사|동아시아역사기행|경제|정치와법|법과사회|정치|사회[・·]?문화|사회와문화|사회문제탐구|역사|과학탐구실험[12]?|역학과에너지|전자기와양자|물질과에너지|화학반응의세계|세포와물질대사|생물의유전|지구시스템과학|행성우주과학)$/.test(n)) return '탐구';
    return null;
  }
  function fmtRange(r) { return r ? r.map(function (v) { return +v.toFixed(1); }).join('~') + '%' : '자료 없음'; }
  function advise(student, scores, year) {
    student = student || {};
    var g = +student.grade, y = +year, rows = scores || [], notes = [];
    var dated = g >= 1 && g <= 3 && g % 1 === 0 && y >= 2000 && y <= 2100 && y % 1 === 0;
    var scale = dated ? (y - g + 1 >= 2025 ? 5 : 9) : null;
    function note(s) { if (notes.indexOf(s) < 0) notes.push(s); }
    if (!dated) note('상담 학년도와 현재 학년을 확인해야 내신 등급 체계를 정할 수 있습니다.');
    function eventOf(r, kind) {
      var terms = kind === '내신' ? TERM_ORDER : MOCK_ORDER, i = terms.indexOf(r.term), rg = +r.grade;
      var ry = present(r.year) ? +r.year : (dated ? y - g + rg : 0);
      if (i < 0 || rg < 1 || rg > 3 || rg % 1 || ry < 2000 || ry > 2100 || ry % 1 || (dated && (rg > g || ry > y || ry !== y - g + rg))) {
        note('시기나 학년도 / 학년을 확인할 수 없는 성적은 비교에서 제외했습니다.'); return null;
      }
      return { key: ry + '|' + rg + '|' + r.term, order: ry * 100 + i, label: ry + '년 ' + rg + '학년 ' + r.term };
    }
    function windows(kind) {
      var events = Object.create(null);
      rows.forEach(function (r) {
        if (r.kind !== kind) return;
        var area = subjectArea(r.subject);
        if (!area) { note('분류가 분명하지 않은 과목은 비교에서 제외했습니다: ' + String(r.subject || '').slice(0, 30)); return; }
        if (AREAS.indexOf(area) < 0) return;
        if (kind === '내신' && !/^[12]학기 종합$/.test(r.term)) {
          if (present(r.rank)) note('내신 비교에는 학기 종합의 확정 등급만 사용합니다. 기말 등급은 종합 입력 후 반영됩니다.');
          return;
        }
        var ev = eventOf(r, kind); if (!ev) return;
        if (!events[ev.key]) { events[ev.key] = ev; ev.rows = Object.create(null); }
        var name = String(r.subject).replace(/\s/g, ''), prev = events[ev.key].rows[name];
        // 저장 시각이 있으면 최근 값, 없으면 마지막 행. 같은 시험의 행 수로 가중하지 않습니다.
        if (!prev || String(r.createdAt || '') >= String(prev.createdAt || '')) events[ev.key].rows[name] = r;
      });
      return Object.keys(events).map(function (k) { return events[k]; }).sort(function (a, b) { return a.order - b.order; }).slice(-2);
    }
    var nx = windows('내신'), mo = windows('모의');
    function summarize(events, kind, area) {
      var subjects = Object.create(null), samples = 0;
      events.forEach(function (ev) {
        var names = Object.keys(ev.rows).filter(function (n) { return subjectArea(n) === area; });
        var individual = area === '탐구' && names.some(function (n) { return !/^(탐구|탐구전체|사회탐구|과학탐구)$/.test(n); });
        var has = false;
        names.forEach(function (n) {
          if (individual && /^(탐구|탐구전체|사회탐구|과학탐구)$/.test(n)) { note('탐구 전체와 개별 과목이 함께 있으면 개별 과목만 사용합니다.'); return; }
          var r = ev.rows[n], range;
          if (kind === '모의' && present(r.percentile)) {
            var p = +r.percentile;
            range = isFinite(p) && p >= 0 && p <= 100 ? [100 - p, 100 - p] : null;
            if (!range) note('0~100 밖의 백분위는 제외했습니다. 입력값을 확인해 주세요.');
          } else {
            range = rankRange(r.rank, kind === '내신' ? scale : 9);
            if (!range && present(r.rank)) note('등급 체계에 맞지 않는 값은 제외했습니다. 등급은 해당 체계의 정수여야 합니다.');
          }
          if (!range) return;
          if (!subjects[n]) subjects[n] = [];
          subjects[n].push(range); has = true;
        });
        if (has) samples++;
      });
      var names = Object.keys(subjects);
      return { range: meanRange(names.map(function (n) { return meanRange(subjects[n]); })), samples: samples, subjects: names };
    }
    var areas = AREAS.map(function (name) {
      var h = summarize(nx, '내신', name), m = summarize(mo, '모의', name), d = difference(h.range, m.range);
      return { name: name, nxRange: h.range, moRange: m.range, deltaRange: d, nxSamples: h.samples, moSamples: m.samples,
        nxSubjects: h.subjects, moSubjects: m.subjects, verdict: d ? signal(d) : '자료 부족' };
    });
    var common = areas.filter(function (a) { return a.nxRange && a.moRange; });
    // 비교 요약도 공통 영역으로만 계산합니다. 한쪽 자료만 있으면 그쪽 범위만 보여 줍니다.
    var h = meanRange((common.length ? common : areas.filter(function (a) { return a.nxRange; })).map(function (a) { return a.nxRange; }));
    var m = meanRange((common.length ? common : areas.filter(function (a) { return a.moRange; })).map(function (a) { return a.moRange; }));
    var d = common.length ? difference(h, m) : null;
    var repeated = common.length >= 2 && common.every(function (a) { return a.nxSamples === 2 && a.moSamples === 2; });
    var mixed = common.some(function (a) { return a.verdict === '내신 쪽이 앞섬'; }) && common.some(function (a) { return a.verdict === '모의 쪽이 앞섬'; });
    var canSuggest = g >= 2 && g <= 3 && repeated && !mixed;
    var out = { scale: scale, nxRange: h, moRange: m, deltaRange: d, areas: areas, commonAreas: common.map(function (a) { return a.name; }),
      nxN: areas.filter(function (a) { return a.nxRange; }).length, moN: areas.filter(function (a) { return a.moRange; }).length,
      nxExams: nx.map(function (e) { return e.label; }), moExams: mo.map(function (e) { return e.label; }),
      checks: [], verdict: common.length < 2 ? '자료 부족' : (mixed ? '영역별 방향이 다름' : signal(d)), text: '', note: '', notes: notes, reviews: [], absolute: [] };
    if (g === 1) out.note = '고1은 성적 특징과 학습 과제를 살펴보며 전형을 자동 지정하지 않습니다.';
    else if (common.length < 2) out.note = '전형 방향을 보려면 수학, 탐구 성적이 필요합니다. 국어, 수학, 탐구 중 내신과 모의에 공통으로 두 영역 이상 있어야 합니다.';
    else if (!repeated) out.note = '공통 영역마다 최근 확정 두 학기와 최근 모의 두 회를 채운 뒤 전형 방향을 제안합니다.';
    else if (mixed) out.note = '영역별 방향이 엇갈려 전체 평균만으로 전형 우선순위를 정하지 않습니다.';
    else out.note = '입력한 성적의 참고 신호입니다. 전형별 지원 조건은 별도로 확인합니다.';
    if (canSuggest) {
      if (out.verdict === '내신 쪽이 앞섬') out.checks.push('stg_gyogwa');
      else if (out.verdict === '모의 쪽이 앞섬') out.checks.push('stg_jeongsi');
      else out.checks.push('stg_both');
    }
    var eligible = g >= 2 && g <= 3 && common.length >= 2;
    var nonsul = eligible && ['준비 중', '시작할 생각 있음'].indexOf(student.nonsulIntent) >= 0;
    if (nonsul) out.checks.push('stg_nonsul');
    // 종합의 상승 신호는 학생부 기록을 볼 계기일 뿐, 학종 적합성이나 합격 가능성이 아닙니다.
    var rawBy = Object.create(null);
    rows.forEach(function (r) {
      if (r.kind !== '내신' || String(r.subject).trim() !== '국어' || !/^[12]학기 (중간|기말)$/.test(r.term) || !present(r.raw) || !isFinite(+r.raw) || +r.raw < 0 || +r.raw > 100) return;
      var ev = eventOf(r, '내신'); if (!ev) return;
      var prev = rawBy[ev.key];
      if (!prev || String(r.createdAt || '') >= String(prev.row.createdAt || '')) rawBy[ev.key] = { order: ev.order, row: r };
    });
    var raw = Object.keys(rawBy).map(function (k) { return rawBy[k]; }).sort(function (a, b) { return a.order - b.order; }).slice(-3);
    var rising = raw.length === 3 && +raw[1].row.raw >= +raw[0].row.raw && +raw[2].row.raw >= +raw[1].row.raw && +raw[2].row.raw - +raw[0].row.raw >= 5;
    if (eligible && rising) out.checks.push('stg_jonghap');
    var blocked = g === 1 ? out.note : (common.length < 2 ? out.note : (!repeated ? out.note : ''));
    out.reviews = [
      { id: 'gyogwa', label: '학생부교과', status: canSuggest && out.verdict === '내신 쪽이 앞섬' ? '검토' : '자료 필요', reason: blocked || (out.verdict === '내신 쪽이 앞섬' ? '내신 쪽 참고 신호가 있습니다. 대학별 반영 교과, 지원 자격과 추천 조건을 확인합니다.' : '내신과 대학별 반영 조건을 함께 확인해야 합니다.') },
      { id: 'jonghap', label: '학생부종합', status: eligible && rising ? '검토' : '자료 필요', reason: eligible && rising ? '최근 국어 시험 원점수 상승이 있어 학생부 기록을 살펴볼 계기가 됩니다. 지원 적합성 판단은 아닙니다.' : (blocked || '희망 학과 관련 이수 과목과 학생부 기록을 확인해야 합니다.') },
      { id: 'nonsul', label: '논술', status: nonsul ? '검토' : '자료 필요', reason: nonsul ? '학생이 논술 준비 의향을 입력했습니다. 유형별 답안, 준비 시간과 대학별 조건을 확인합니다.' : (blocked || '준비 의향과 유형별 진단이 필요합니다. 모의 성적만으로 권하지 않습니다.') },
      { id: 'jeongsi', label: '정시', status: canSuggest && out.verdict === '모의 쪽이 앞섬' ? '검토' : '자료 필요', reason: blocked || (out.verdict === '모의 쪽이 앞섬' ? '모의 쪽 참고 신호가 있습니다. 시험 종류와 대학별 수능 반영 방식을 확인합니다.' : '최근 전체 영역 성적과 대학별 수능 반영 방식을 확인해야 합니다.') }
    ];
    var latestAbs = Object.create(null);
    rows.forEach(function (r) {
      var area = subjectArea(r.subject);
      if (r.kind !== '모의' || (area !== '영어' && area !== '한국사') || !rankRange(r.rank, 9)) return;
      var ev = eventOf(r, '모의'); if (!ev) return;
      if (!latestAbs[area] || ev.order >= latestAbs[area].order) latestAbs[area] = { subject: area, rank: String(r.rank), label: ev.label, order: ev.order };
    });
    out.absolute = Object.keys(latestAbs).map(function (k) { return latestAbs[k]; });
    if (common.length) out.text = '입력된 ' + out.commonAreas.join(', ') + ' 성적의 등급 구간을 참고하면 내신은 상위 ' + fmtRange(h) + ', 모의는 상위 ' + fmtRange(m) + ' 범위입니다. 학교와 전국의 응시 집단이 달라 이 수치만으로 지원 가능성이나 전형의 우선순위를 확정할 수는 없습니다.';
    note('내신은 최근 학기 종합 두 학기, 모의는 최근 두 회입니다. 과목별로 요약한 뒤 공통 영역을 같은 비중으로 비교합니다.');
    note('시험 종류는 현재 입력 자료에서 확인되지 않습니다. 학교와 전국의 비교 집단 차이는 보정하지 않았습니다.');
    note('차이 구간의 ±5%p는 임시 운영값입니다. 합격 가능성, 통계적 신뢰구간이나 수능 최저 충족 판단이 아닙니다.');
    return out;
  }

  // 자동으로 켜 둘 만한 체크 (선생님이 끌 수 있음)
  function suggest(sm, adv) {
    var out = (adv && adv.checks) ? adv.checks.slice() : [];
    if (sm.trend === 'up') out.push('pos_up'); else if (sm.trend === 'down') out.push('pos_down'); else if (sm.trend === 'flat') out.push('pos_flat');
    return out;
  }

  // ── 조립기 ──
  function compose(student, scores, checked, opts) {
    var name = String(student && student.name || '학생'), nick = nickOf(name), seed = hash(name);
    var on = {}; (checked || []).forEach(function (id) { if (BY[id]) on[id] = 1; });
    var list = function (g) { return GROUPS.filter(function (x) { return x.id === g; })[0].items.filter(function (it) { return on[it.id]; }); };
    var pos = list('pos'), str = list('str'), grw = list('grw'), stg = list('stg'), pln = list('pln').filter(function (it) { return it.step; }), cls = list('cls');
    var sm = summary(scores);

    // 1. 현재 위치: 자동 성적 요약 + 체크한 문장
    var position = [summaryText(sm, name)].concat(pos.map(function (it) { return it.flow; })).filter(Boolean).join(' ');
    // 2. 성적 추이: 숫자 변화만
    var trend = trendText(sm);
    // 4. 공부 방향: 입시 방향 + 학습 계획
    var adv = advise(student, scores, opts && opts.year);
    var useAdv = adv.text && (on.stg_gyogwa || on.stg_jeongsi || on.stg_both || on.stg_nonsul) && !(opts && opts.noCompare);
    var dir = (useAdv ? [adv.text] : []).concat(stg.map(function (it) { return it.flow; }));
    if (pln.length) dir.push((on.pln_agreed ? nick + ' 학생과 함께 정한 학습 계획은 다음과 같습니다.' : '남은 기간의 학습 계획은 다음과 같습니다.') + '\n' + pln.map(function (it, i) { return (i + 1) + '. ' + it.step; }).join('\n'));
    var direction = dir.join(' ');

    // 5. 종합 의견: 강점 문단 → 보완 문단(보완점마다 익힐 것) → 맺음
    var paras = [], first = true, nm = name + ' 학생은';
    var NEXT = ['또한', '여기에 더해', '그리고'];
    if (str.length) {
      var p = [nm + ' ' + str[0].flow];
      str.slice(1).forEach(function (it, i) { p.push(NEXT[(seed + i) % NEXT.length] + ' ' + it.flow); });
      if (str.length >= 2) {
        var g0 = str[0].gist, g1 = str[str.length - 1].gist;
        p.push(j(g0, '과', '와') + ' ' + j(g1, '이', '가') + ' 지금처럼 이어진다면, 낯선 지문 앞에서도 흔들리지 않는 힘으로 자라리라 믿습니다.');
      }
      paras.push(p); first = false;
    }
    if (grw.length) {
      var q = grw.map(function (it, i) { return (i === 0 ? (first ? nm + ' ' : '다만 ') : '또 ') + it.grow[0]; });
      var acts = grw.map(function (it) { return it.grow[1]; });
      var last = acts[acts.length - 1];
      q.push('앞으로는 ' + (acts.length > 1 ? acts.slice(0, -1).join(', ') + ', 그리고 ' : '') + j(last, '을', '를') + ' 몸에 익히도록 주의한다면 지금보다 국어 과목이 더욱 쉽게 느껴질 것 같습니다.');
      paras.push(q); first = false;
    }
    var homes = cls.filter(function (it) { return it.home; }).map(function (it) { return it.home; });
    paras.push([homes.length ? homes.join(' ') : '가정에서도 ' + j(nick, '이', '') + '의 노력을 많이 응원해 주세요.']);
    var opinion = paras.map(function (p) { return p.join(' '); }).join('\n\n');
    // 처음만 성+이름, 그 뒤는 이름만
    var at = opinion.indexOf(nm) + nm.length;
    if (at > nm.length - 1) opinion = opinion.slice(0, at) + opinion.slice(at).split(name + ' 학생').join(nick + ' 학생');

    var recommend = cls.filter(function (it) { return it.course; }).map(function (it) { return it.course; }).join(', ');
    return { position: position, trend: trend, direction: direction, opinion: opinion, recommend: recommend, summary: sm, advice: adv };
  }

  return { GROUPS: GROUPS, compose: compose, summary: summary, suggest: suggest, advise: advise, nickOf: nickOf };
})();
if (typeof module !== 'undefined') module.exports = ConsultDraft;

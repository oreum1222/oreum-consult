/* 학부모 결과지용 정보. 저장된 상담 선택만 읽으며 성적으로 전형을 다시 추천하지 않습니다. */
var ParentReport = (function () {
  'use strict';
  var TYPES = [
    { id: 'gyogwa', label: '학생부교과', description: '학교생활기록부의 교과 성적을 중심으로 평가합니다.', review: '대학별 반영 교과와 계산 방식, 지원 자격, 수능 최저학력기준 적용 여부를 확인합니다.' },
    { id: 'jonghap', label: '학생부종합', description: '학교생활기록부의 다양한 기록을 바탕으로 학업 과정과 역량을 종합적으로 평가합니다.', review: '희망 학과와 관련된 과목 이수와 수업 기록, 대학별 평가 기준과 면접 여부를 확인합니다.' },
    { id: 'nonsul', label: '논술', description: '대학별 논술고사를 주된 평가 요소로 반영합니다.', review: '출제 유형과 답안 작성 준비, 수능 최저학력기준 적용 여부를 확인합니다.' },
    { id: 'jeongsi', label: '정시', description: '정시모집의 수능 위주 전형은 수능 성적을 중심으로 평가합니다.', review: '모집단위별 수능 반영 영역과 비율, 영어와 한국사의 반영 방식을 확인합니다.' }
  ];
  var RESERVED = ['__proto__', 'constructor', 'prototype'];
  function details(record) {
    var value = record && record.reportDetails, raw, out = {};
    try {
      if (typeof value === 'string' && value.length > 48000) return out;
      raw = typeof value === 'string' ? JSON.parse(value || '{}') : value;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
      Object.keys(raw).forEach(function (key) {
        if (RESERVED.indexOf(key) < 0 && typeof raw[key] === 'string' && raw[key].length <= 4000) out[key] = raw[key];
      });
    } catch (_) { return {}; }
    return out;
  }
  function checks(value) {
    var list = Array.isArray(value) ? value : (typeof value === 'string' ? value.split(',') : []), out = [];
    list.forEach(function (id) {
      if (typeof id !== 'string') return;
      id = id.trim();
      if (/^[a-z][a-z0-9_]{0,39}$/.test(id) && out.indexOf(id) < 0 && out.length < 80) out.push(id);
    });
    return out;
  }
  function admissions(record) {
    var saved = details(record), selected = checks(saved.consultChecks), held = selected.indexOf('stg_pending') >= 0;
    var types = TYPES.map(function (type) {
      return { id: type.id, label: type.label, description: type.description, review: type.review,
        selected: !held && selected.indexOf('stg_' + type.id) >= 0 };
    });
    var active = types.filter(function (type) { return type.selected; });
    var both = !held && selected.indexOf('stg_both') >= 0, has = both || active.length > 0;
    return { types: types, selectedIds: active.map(function (type) { return type.id; }),
      direction: !has ? '전형 방향은 자료 확인 후 판단합니다.' : (both ? '수시와 정시 병행 검토' : active.map(function (type) { return type.label; }).join(' / ') + ' 검토'),
      reason: typeof saved.admissionReason === 'string' ? saved.admissionReason.trim() : '', hasSelection: !!has, pending: !has };
  }
  function recordDetails(record, checked, reason) {
    var saved = details(record);
    saved.consultChecks = checks(checked === undefined ? saved.consultChecks : checked).join(',');
    if (reason !== undefined) saved.admissionReason = typeof reason === 'string' ? reason.slice(0, 4000) : '';
    if (saved.admissionReason === undefined) saved.admissionReason = '';
    var json = JSON.stringify(saved);
    if (json.length > 48000) throw new Error('추가 보고서 내용이 너무 깁니다. 내용을 줄인 뒤 다시 저장해 주세요.');
    return json;
  }
  function goalItems(value) {
    if (typeof value !== 'string') return [];
    var out = [];
    value.split(/[,，/／\r\n]+/).forEach(function (item) {
      item = item.trim().slice(0, 200);
      if (item && out.indexOf(item) < 0 && out.length < 40) out.push(item);
    });
    return out;
  }
  function goals(student) {
    student = student || {};
    return [
      { id: 'wish', label: '희망 대학', items: goalItems(student.goalUnivs), emptyText: '희망 대학을 아직 입력하지 않았습니다.' },
      { id: 'floor', label: '마지노선', items: goalItems(student.marginUniv), emptyText: '마지노선 대학을 아직 입력하지 않았습니다.' },
      { id: 'major', label: '희망 학과', items: goalItems(student.majors), emptyText: '희망 학과를 아직 입력하지 않았습니다.' }
    ];
  }
  return { admissions: admissions, details: details, recordDetails: recordDetails, goals: goals };
})();
if (typeof module !== 'undefined') module.exports = ParentReport;

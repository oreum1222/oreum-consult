var ReportModel = (function () {
  var fields = [
    ['headline','상담 핵심 한 문장'], ['strength','현재 강점'], ['priority','가장 먼저 보완할 과제'], ['target','다음 점검 목표'],
    ['korean','국어 / 확인한 근거와 실행 과제'], ['math','수학 / 확인한 근거와 실행 과제'], ['english','영어 / 확인한 근거와 실행 과제'],
    ['recordStatus','생기부 검토 상태 (미검토 / 일부 확인 / 검토 완료)'], ['recordEvidence','생기부 / 실제 확인한 과목과 기록'], ['recordGap','생기부 / 보완 과제와 추가 확인 자료'],
    ['gradeScale','내신 등급 체계 (5 또는 9 / 미확인 시 비움)'], ['admissionBasis','진학 판단 기준 (지원 연도 / 등급 체계 / 전형 / 확인 자료)'], ['reachReason','상향 / 검토 근거와 충족할 조건'], ['fitReason','적정 / 검토 근거와 충족할 조건'], ['safeReason','안정 / 검토 근거와 충족할 조건'],
    ['week1','1주차 / 할 일과 완료 기준'], ['week2','2주차 / 할 일과 완료 기준'], ['week3','3주차 / 할 일과 완료 기준'], ['week4','4주차 / 할 일과 완료 기준'],
    ['nextDate','다음 점검 일시'], ['nextCheck','다음 상담에서 확인할 결과물'], ['parentRole','가정에서 도와주실 일'], ['classReason','추천 수업이 필요한 이유']
  ];
  function parse(value) {
    try { var raw = typeof value === 'string' ? JSON.parse(value || '{}') : value; var out = {};
      if (!raw || Array.isArray(raw) || typeof raw !== 'object') return out;
      fields.forEach(function (f) { if (typeof raw[f[0]] === 'string') out[f[0]] = raw[f[0]].slice(0,4000); }); return out;
    } catch (_) { return {}; }
  }
  function number(v) { return v == null || String(v).trim() === '' || !isFinite(Number(v)) ? null : Number(v); }
  function order(r) { var term = String(r.term || ''), mo = /^(\d+)월/.exec(term); return Number(r.year || 0)*10000 + Number(r.grade || 0)*100 + (mo ? Number(mo[1]) : /수능/.test(term) ? 11.5 : (/2학기/.test(term) ? (/중간/.test(term)?10:12) : (/중간/.test(term)?4:7)) + (/종합/.test(term)?.5:0)); }
  function latest(scores,subject,metric,kind) { return scores.filter(function(r){return r.subject===subject && r.kind===(kind||'내신') && number(r[metric])!==null;}).sort(function(a,b){return order(b)-order(a);})[0] || null; }
  return {fields:fields,parse:parse,number:number,latest:latest,order:order};
})();
if (typeof module !== 'undefined') module.exports = ReportModel;

// 구글 시트 > 확장 프로그램 > Apps Script 에 아래 코드를 붙여넣고
// [배포] -> [새 배포] -> 유형: [웹 앱] -> 액세스 권한: [모든 사용자] 로 배포하세요.

function doPost(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var data = JSON.parse(e.postData.contents);

  var tabName = data.sheetName || '기타';
  if (!data.sheetName && data.episode) {
    if (data.episode.indexOf('사막') !== -1) tabName = '사막';
    else if (data.episode.indexOf('열대우림') !== -1) tabName = '열대우림';
    else if (data.episode.indexOf('설원') !== -1 || data.episode.indexOf('빙설') !== -1) tabName = '빙설기후';
  }

  var sheet = ss.getSheetByName(tabName);
  if (!sheet) {
    sheet = ss.insertSheet(tabName);
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow([
      '기록 시각',
      '학번·이름',
      '에피소드',
      '결과',
      '생존 등급',
      '칭호',
      '생존 시간',
      '원샷 퀴즈',
      '남은 체력'
    ]);
  }

  sheet.appendRow([
    data.timestamp || '',
    data.student || '',
    data.episode || '',
    data.result || '',
    data.grade || '',
    data.title || '',
    data.time || '',
    data.quiz || '',
    data.hp != null ? data.hp : ''
  ]);

  return ContentService
    .createTextOutput(JSON.stringify({ status: 'ok', sheet: tabName }))
    .setMimeType(ContentService.MimeType.JSON);
}

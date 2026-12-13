/**
 * 구글 시트(Google Apps Script 웹 앱) 결과 자동 기록 모듈
 * 아래 SHEET_WEBHOOK_URL에 선생님의 Apps Script 웹 앱 배포 URL을 입력하세요.
 */
export const SHEET_WEBHOOK_URL = 'https://script.google.com/macros/s/AKfycbzZqON-9SsEd80_Zt_IsCmGSlum8F7EmWDhdY92fZroihb5cAIUwz8z28XJD-MFZy69/exec';

const STORAGE_KEY = 'survival_student_name';

export function getStudentName() {
  try {
    return localStorage.getItem(STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setStudentName(name) {
  try {
    localStorage.setItem(STORAGE_KEY, (name || '').trim());
  } catch {
    // ignore storage errors
  }
}

export function bindStudentInput(inputEl) {
  if (!inputEl) return;
  inputEl.value = getStudentName();
  inputEl.addEventListener('input', () => {
    setStudentName(inputEl.value);
  });
}

export async function submitSurvivalResult({
  episode,
  victory,
  grade,
  title,
  elapsedTime,
  firstTryCount,
  quizIndex,
  hp
}) {
  if (!SHEET_WEBHOOK_URL) {
    return { sent: false, reason: 'unconfigured' };
  }

  const mins = String(Math.floor(elapsedTime / 60)).padStart(2, '0');
  const secs = String(Math.floor(elapsedTime % 60)).padStart(2, '0');

  let sheetName = '기타';
  if (episode.includes('사막')) sheetName = '사막';
  else if (episode.includes('열대우림')) sheetName = '열대우림';
  else if (episode.includes('설원') || episode.includes('빙설')) sheetName = '빙설기후';

  const payload = {
    sheetName,
    timestamp: new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }),
    student: getStudentName() || '미입력',
    episode,
    result: victory ? '탈출 성공' : '생존 실패',
    grade,
    title,
    time: `${mins}:${secs}`,
    quiz: `${firstTryCount}/${quizIndex}`,
    hp: Math.max(0, Math.round(hp))
  };

  try {
    await fetch(SHEET_WEBHOOK_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    return { sent: true };
  } catch (err) {
    console.warn('구글 시트 전송 실패:', err);
    return { sent: false, reason: 'network_error' };
  }
}

const KEY = 'rebalance-last-notified'

export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window
}

export async function requestPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported()) return 'unsupported'
  return Notification.requestPermission()
}

/** D-3, D-Day, 지난 경우 하루 한 번만 브라우저 알림을 띄운다. */
export function maybeNotify(daysLeft: number, today: string, drift: boolean) {
  if (!notificationsSupported() || Notification.permission !== 'granted') return
  let body: string | null = null
  if (daysLeft === 3) body = '3일 뒤 리밸런싱 예정일입니다. 잔고를 미리 확인해 두세요.'
  else if (daysLeft === 0) body = '오늘이 리밸런싱 예정일입니다.'
  else if (daysLeft < 0) body = `리밸런싱 예정일이 ${-daysLeft}일 지났습니다.`
  else if (drift) body = '목표 비중에서 허용 오차 이상 벗어났습니다.'
  if (!body) return
  const key = `${today}:${body}`
  if (localStorage.getItem(KEY) === key) return
  localStorage.setItem(KEY, key)
  try {
    new Notification('📈 리밸런싱 알림', { body, icon: `${import.meta.env.BASE_URL}icon.svg`, tag: 'rebalance' })
  } catch {
    // 일부 모바일 브라우저는 페이지에서 직접 Notification 생성 불가 — 서비스 워커로 시도
    navigator.serviceWorker?.ready.then((reg) => reg.showNotification('📈 리밸런싱 알림', { body, tag: 'rebalance' }))
  }
}

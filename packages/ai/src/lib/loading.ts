// LINE hides the animation when the answer arrives. It shows none in groups.
export async function showLoading(token: string, userId: string) {
  try {
    await fetch('https://api.line.me/v2/bot/chat/loading/start', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ chatId: userId, loadingSeconds: 60 }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // The answer matters more than the animation.
  }
}

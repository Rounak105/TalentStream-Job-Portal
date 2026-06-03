async function test() {
  try {
    const res = await fetch('https://hasjob.co/feed');
    if (res.ok) {
      const text = await res.text();
      const match = text.match(/<entry>([\s\S]*?)<\/entry>/);
      if (match) {
        console.log('First Entry HTML:');
        console.log(match[1]);
      } else {
        console.log('No <entry> found in feed.');
      }
    } else {
      console.log('RSS Feed failed:', res.status);
    }
  } catch (err) {
    console.error('RSS Feed error:', err.message);
  }
}
test();

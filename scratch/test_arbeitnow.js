async function test() {
  try {
    const res = await fetch('https://www.arbeitnow.com/api/job-board-api');
    if (res.ok) {
      const data = await res.json();
      console.log('Arbeitnow API success! Total jobs in batch:', data.data ? data.data.length : 0);
      if (data.data && data.data.length > 0) {
        console.log('Sample Job:', data.data[0]);
      }
    } else {
      console.log('Arbeitnow API status:', res.status);
    }
  } catch (err) {
    console.error('Arbeitnow API error:', err.message);
  }
}
test();

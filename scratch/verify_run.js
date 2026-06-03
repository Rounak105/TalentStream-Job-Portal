const API_BASE = 'http://127.0.0.1:8001';

async function testSystem() {
  console.log("==================================================");
  console.log("RUNNING JOB FETCHING SYSTEM INTEGRATION TEST (NODE)");
  console.log("==================================================");

  // 1. Verify Health Endpoint
  console.log("\n[1/4] Verifying health check endpoint...");
  try {
    const res = await fetch(`${API_BASE}/health?nocache=${Date.now()}`);
    if (!res.ok) throw new Error(`Health status returned ${res.status}`);
    const health = await res.json();
    console.log("  Health status: OK");
    console.log(`  Database Adapter: ${health.database.status} (${health.database.details})`);
    console.log(`  Uptime: ${health.uptime.formatted}`);
    console.log(`  Environment Mode: ${health.environment.sandbox_mode ? 'Sandbox' : 'Production'}`);
  } catch (err) {
    console.error("  ❌ Health check verification failed:", err.message);
    process.exit(1);
  }

  // 2. Fetch Job Listings
  console.log("\n[2/4] Retrieving normalized job postings...");
  let jobs = [];
  try {
    const res = await fetch(`${API_BASE}/jobs`);
    if (!res.ok) throw new Error(`Jobs retrieval returned ${res.status}`);
    jobs = await res.json();
    console.log(`  Successfully fetched ${jobs.length} jobs.`);
    if (jobs.length > 0) {
      console.log("\nSample Job Entry:");
      const sample = jobs[0];
      console.log(`  - Title:           ${sample.title}`);
      console.log(`  - Company:         ${sample.company}`);
      console.log(`  - Location:        ${sample.location}`);
      console.log(`  - Platform:        ${sample.platform}`);
      console.log(`  - Posted Time:     ${sample.posted_time}`);
      console.log(`  - URL:             ${sample.job_url}`);
      console.log(`  - Skills:          ${JSON.stringify(sample.skills)}`);
      console.log(`  - Salary:          ${sample.salary || 'N/A'}`);
      console.log(`  - Employment Type: ${sample.employment_type}`);
    }
  } catch (err) {
    console.error("  ❌ Fetching jobs failed:", err.message);
    process.exit(1);
  }

  // 3. Test CRUD Flow (Create, Update, Delete)
  console.log("\n[3/4] Testing Administrative CRUD Operations...");
  let testJobId = null;
  const uniqueUrl = `https://test-integration-url.com/job-${Date.now()}`;
  
  // A. Create Job
  try {
    console.log("  Creating manual test job listing...");
    const createRes = await fetch(`${API_BASE}/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: "Integration Test Engineer",
        company: "TestCorp",
        location: "Remote (US)",
        platform: "Manual",
        posted_time: new Date().toISOString(),
        job_url: uniqueUrl,
        skills: ["Node.js", "Jest", "CI/CD"],
        salary: "$120,000 - $140,000",
        employment_type: "Full-time"
      })
    });
    if (!createRes.ok) throw new Error(`Create returned ${createRes.status}`);
    const createdJob = await createRes.json();
    testJobId = createdJob.id;
    console.log(`  ✅ Job created successfully (ID: ${testJobId}).`);
  } catch (err) {
    console.error("  ❌ Create job failed:", err.message);
    process.exit(1);
  }

  // B. Update Job
  try {
    console.log("  Updating test job listing...");
    const updateRes = await fetch(`${API_BASE}/jobs/${testJobId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: "Lead Integration Test Engineer",
        salary: "$140,000 - $160,000"
      })
    });
    if (!updateRes.ok) throw new Error(`Update returned ${updateRes.status}`);
    const updatedJob = await updateRes.json();
    console.log(`  ✅ Job updated successfully. New title: "${updatedJob.title}"`);
  } catch (err) {
    console.error("  ❌ Update job failed:", err.message);
    process.exit(1);
  }

  // C. Delete Job
  try {
    console.log("  Deleting test job listing...");
    const deleteRes = await fetch(`${API_BASE}/jobs/${testJobId}`, {
      method: 'DELETE'
    });
    if (!deleteRes.ok) throw new Error(`Delete returned ${deleteRes.status}`);
    const deleteResult = await deleteRes.json();
    console.log(`  ✅ Job deleted successfully: ${JSON.stringify(deleteResult)}`);
  } catch (err) {
    console.error("  ❌ Delete job failed:", err.message);
    process.exit(1);
  }

  console.log("\n[4/4] Verifying deletion...");
  try {
    const checkRes = await fetch(`${API_BASE}/jobs/${testJobId}`);
    if (checkRes.status === 404) {
      console.log("  ✅ Verification successful: Job is no longer queryable (404).");
    } else {
      throw new Error(`Expected 404 Not Found, but received ${checkRes.status}`);
    }
  } catch (err) {
    console.error("  ❌ Deletion verification failed:", err.message);
    process.exit(1);
  }

  console.log("\n==================================================");
  console.log("INTEGRATION TEST PASSED SUCCESSFULLY!");
  console.log("==================================================");
}

testSystem();

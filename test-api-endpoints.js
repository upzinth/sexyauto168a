const http = require('http');

async function testAPI(endpoint, description) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 3000,
      path: endpoint,
      method: 'GET',
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      let data = '';

      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve({
            endpoint,
            description,
            status: res.statusCode,
            success: res.statusCode === 200,
            dataSize: data.length,
            recordCount: Array.isArray(parsed) ? parsed.length : 
                         parsed.tables ? parsed.tables.length :
                         parsed.rounds ? parsed.rounds.length : 
                         Object.keys(parsed).length
          });
        } catch (e) {
          resolve({
            endpoint,
            description,
            status: res.statusCode,
            success: false,
            error: 'Invalid JSON response'
          });
        }
      });
    });

    req.on('error', (error) => {
      resolve({
        endpoint,
        description,
        success: false,
        error: error.message
      });
    });

    req.setTimeout(5000, () => {
      req.destroy();
      resolve({
        endpoint,
        description,
        success: false,
        error: 'Timeout'
      });
    });

    req.end();
  });
}

async function runTests() {
  console.log('🧪 Testing API Endpoints...\n');
  console.log('=' .repeat(70));

  const tests = [
    ['/api/auth/me', 'Authentication check'],
    ['/api/tables', 'Get all tables (with dealer & bet limits)'],
    ['/api/rounds', 'Get all rounds'],
    ['/api/rounds?limit=10', 'Get recent 10 rounds'],
    ['/api/reports/overview', 'Get overview report'],
    ['/api/reports/overview?tableId=1', 'Get report for table 1'],
  ];

  const results = [];

  for (const [endpoint, description] of tests) {
    const result = await testAPI(endpoint, description);
    results.push(result);
    
    const status = result.success ? '✅' : '❌';
    console.log(`\n${status} ${description}`);
    console.log(`   Endpoint: ${endpoint}`);
    console.log(`   Status: ${result.status || 'ERROR'}`);
    if (result.success) {
      console.log(`   Data size: ${result.dataSize} bytes`);
      console.log(`   Records: ${result.recordCount}`);
    } else {
      console.log(`   Error: ${result.error}`);
    }
  }

  console.log('\n' + '='.repeat(70));
  console.log('📊 Test Summary:');
  console.log('=' .repeat(70));
  
  const passed = results.filter(r => r.success).length;
  const failed = results.filter(r => !r.success).length;
  
  console.log(`Total tests: ${results.length}`);
  console.log(`Passed: ${passed} ✅`);
  console.log(`Failed: ${failed} ❌`);
  console.log(`Success rate: ${Math.round((passed / results.length) * 100)}%`);

  return results;
}

runTests().catch(console.error);

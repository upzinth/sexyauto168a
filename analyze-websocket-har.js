const fs = require('fs');
const path = require('path');

function analyzeHARFiles() {
  console.log('🔍 Analyzing HAR Files for WebSocket Data...\n');
  console.log('='.repeat(70));

  const harDir = path.join(__dirname, 's1');
  const harFiles = fs.readdirSync(harDir).filter(f => f.endsWith('.har'));

  const findings = {
    websocketLibraries: new Set(),
    websocketUrls: new Set(),
    apiEndpoints: new Set(),
    cardRelatedRequests: [],
    gameRelatedRequests: [],
    allDomains: new Set()
  };

  console.log(`\n📁 Found ${harFiles.length} HAR files\n`);

  harFiles.forEach((file, index) => {
    console.log(`Analyzing ${file}...`);
    
    try {
      const harPath = path.join(harDir, file);
      const harData = JSON.parse(fs.readFileSync(harPath, 'utf8'));
      const entries = harData.log.entries || [];

      entries.forEach(entry => {
        const url = entry.request.url;
        const domain = new URL(url).hostname;
        findings.allDomains.add(domain);

        // Check for WebSocket-related URLs
        if (url.includes('webSocket') || url.includes('websocket')) {
          findings.websocketLibraries.add(url);
        }

        // Check for game/card related endpoints
        if (url.includes('game') || url.includes('card') || url.includes('baccarat')) {
          findings.gameRelatedRequests.push({
            file,
            method: entry.request.method,
            url,
            status: entry.response?.status
          });
        }

        // Check for query endpoints
        if (url.includes('query') || url.includes('Query')) {
          findings.apiEndpoints.add(url);
        }

        // Check response for card data
        if (entry.response?.content?.text) {
          const text = entry.response.content.text;
          if (text.includes('card') || text.includes('Card') || 
              text.includes('rank') || text.includes('suit')) {
            findings.cardRelatedRequests.push({
              file,
              url,
              hasCardData: true,
              contentSize: text.length
            });
          }
        }
      });

    } catch (error) {
      console.log(`  ❌ Error reading ${file}: ${error.message}`);
    }
  });

  // Print findings
  console.log('\n' + '='.repeat(70));
  console.log('📊 Analysis Results\n');

  console.log('🌐 Domains Found:');
  findings.allDomains.forEach(domain => console.log(`   - ${domain}`));

  console.log('\n📚 WebSocket Libraries:');
  if (findings.websocketLibraries.size > 0) {
    findings.websocketLibraries.forEach(lib => console.log(`   ✅ ${lib}`));
  } else {
    console.log('   ❌ No WebSocket libraries found');
  }

  console.log('\n🔌 API Endpoints (sample):');
  const endpoints = Array.from(findings.apiEndpoints).slice(0, 10);
  endpoints.forEach(ep => {
    const url = new URL(ep);
    console.log(`   - ${url.pathname}${url.search}`);
  });
  if (findings.apiEndpoints.size > 10) {
    console.log(`   ... and ${findings.apiEndpoints.size - 10} more`);
  }

  console.log('\n🎮 Game-Related Requests:');
  if (findings.gameRelatedRequests.length > 0) {
    findings.gameRelatedRequests.slice(0, 5).forEach(req => {
      console.log(`   ${req.method} ${new URL(req.url).pathname} (${req.status})`);
    });
    if (findings.gameRelatedRequests.length > 5) {
      console.log(`   ... and ${findings.gameRelatedRequests.length - 5} more`);
    }
  } else {
    console.log('   ❌ No game-related requests found');
  }

  console.log('\n🃏 Card Data in Responses:');
  if (findings.cardRelatedRequests.length > 0) {
    console.log(`   ✅ Found ${findings.cardRelatedRequests.length} responses with card data`);
    findings.cardRelatedRequests.slice(0, 3).forEach(req => {
      console.log(`   - ${path.basename(req.file)}: ${new URL(req.url).pathname} (${req.contentSize} bytes)`);
    });
  } else {
    console.log('   ❌ No card data found in responses');
  }

  // Save detailed findings
  const reportPath = path.join(__dirname, 'websocket-har-analysis.json');
  fs.writeFileSync(reportPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    filesAnalyzed: harFiles.length,
    domains: Array.from(findings.allDomains),
    websocketLibraries: Array.from(findings.websocketLibraries),
    apiEndpoints: Array.from(findings.apiEndpoints),
    gameRelatedRequests: findings.gameRelatedRequests,
    cardRelatedRequests: findings.cardRelatedRequests
  }, null, 2));

  console.log('\n' + '='.repeat(70));
  console.log(`📄 Detailed report saved to: ${reportPath}`);
  console.log('='.repeat(70));

  return findings;
}

// Run analysis
analyzeHARFiles();

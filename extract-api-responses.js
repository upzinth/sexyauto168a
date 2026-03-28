const fs = require('fs');
const path = require('path');

function extractAPIResponses() {
  console.log('🔍 Extracting API Response Data...\n');
  console.log('='.repeat(70));

  const harDir = path.join(__dirname, 's1');
  const harFiles = fs.readdirSync(harDir).filter(f => f.endsWith('.har'));

  const apiData = {
    queryWebGameHallDatas: [],
    queryInitWebGameHall: [],
    queryWebGameHallRoad: [],
    queryWebGameHallInformation: [],
    queryGameHallActiveBetLimit: []
  };

  harFiles.forEach((file) => {
    const harPath = path.join(harDir, file);
    const harData = JSON.parse(fs.readFileSync(harPath, 'utf8'));
    const entries = harData.log.entries || [];

    entries.forEach(entry => {
      const url = entry.request.url;
      const response = entry.response;

      // Extract queryWebGameHallDatas
      if (url.includes('queryWebGameHallDatas') && response?.content?.text) {
        try {
          const data = JSON.parse(response.content.text);
          apiData.queryWebGameHallDatas.push({
            file,
            url,
            data: data,
            size: response.content.text.length
          });
        } catch (e) {}
      }

      // Extract queryInitWebGameHall
      if (url.includes('queryInitWebGameHall') && response?.content?.text) {
        try {
          const data = JSON.parse(response.content.text);
          apiData.queryInitWebGameHall.push({
            file,
            url,
            data: data,
            size: response.content.text.length
          });
        } catch (e) {}
      }

      // Extract queryWebGameHallRoad
      if (url.includes('queryWebGameHallRoad') && response?.content?.text) {
        try {
          const data = JSON.parse(response.content.text);
          apiData.queryWebGameHallRoad.push({
            file,
            url,
            data: data,
            size: response.content.text.length
          });
        } catch (e) {}
      }

      // Extract queryWebGameHallInformation
      if (url.includes('queryWebGameHallInformation') && response?.content?.text) {
        try {
          const data = JSON.parse(response.content.text);
          apiData.queryWebGameHallInformation.push({
            file,
            url,
            data: data,
            size: response.content.text.length
          });
        } catch (e) {}
      }

      // Extract queryGameHallActiveBetLimit
      if (url.includes('queryGameHallActiveBetLimit') && response?.content?.text) {
        try {
          const data = JSON.parse(response.content.text);
          apiData.queryGameHallActiveBetLimit.push({
            file,
            url,
            data: data,
            size: response.content.text.length
          });
        } catch (e) {}
      }
    });
  });

  // Analyze findings
  console.log('\n📊 API Response Summary:\n');

  Object.keys(apiData).forEach(apiName => {
    const responses = apiData[apiName];
    console.log(`${apiName}:`);
    console.log(`  Found: ${responses.length} responses`);
    
    if (responses.length > 0) {
      const sample = responses[0].data;
      console.log(`  Sample keys: ${Object.keys(sample).join(', ')}`);
      
      // Check for card-related data
      const jsonStr = JSON.stringify(sample);
      if (jsonStr.includes('card') || jsonStr.includes('Card')) {
        console.log(`  ✅ Contains card-related data`);
      }
      if (jsonStr.includes('dealer') || jsonStr.includes('Dealer')) {
        console.log(`  ✅ Contains dealer data`);
      }
      if (jsonStr.includes('bet') || jsonStr.includes('Bet')) {
        console.log(`  ✅ Contains bet data`);
      }
    }
    console.log('');
  });

  // Save sample responses
  const samplesDir = path.join(__dirname, 'api-samples');
  if (!fs.existsSync(samplesDir)) {
    fs.mkdirSync(samplesDir);
  }

  Object.keys(apiData).forEach(apiName => {
    if (apiData[apiName].length > 0) {
      const sample = apiData[apiName][0];
      const filename = path.join(samplesDir, `${apiName}.json`);
      fs.writeFileSync(filename, JSON.stringify(sample.data, null, 2));
      console.log(`💾 Saved sample: ${apiName}.json`);
    }
  });

  console.log('\n' + '='.repeat(70));
  console.log('✅ Analysis complete!');
  console.log('='.repeat(70));

  return apiData;
}

extractAPIResponses();

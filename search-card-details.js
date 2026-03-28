const fs = require('fs');
const path = require('path');

function searchCardDetails() {
  console.log('🃏 Searching for Card Details in API Responses...\n');
  console.log('='.repeat(70));

  const samplesDir = path.join(__dirname, 'api-samples');
  const files = fs.readdirSync(samplesDir).filter(f => f.endsWith('.json'));

  const findings = {
    cardEvents: [],
    gameResults: [],
    roadData: [],
    otherCardData: []
  };

  files.forEach(file => {
    const filePath = path.join(samplesDir, file);
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const jsonStr = JSON.stringify(data);

    console.log(`\n📄 Analyzing ${file}...`);

    // Search for card-related events
    if (jsonStr.includes('GP_ONE_CARD_DRAWN') || jsonStr.includes('CARD')) {
      console.log('  ✅ Found card-related events');
      
      // Extract dealer events
      if (data.tableItems) {
        data.tableItems.forEach(item => {
          if (item.dealerEvent) {
            const event = item.dealerEvent;
            if (event.eventType && event.eventType.includes('CARD')) {
              findings.cardEvents.push({
                file,
                eventType: event.eventType,
                tableID: event.tableID,
                gameRound: event.gameRound,
                fullEvent: event
              });
            }
          }
        });
      }
    }

    // Search for game results
    if (jsonStr.includes('result') || jsonStr.includes('Result') || 
        jsonStr.includes('winner') || jsonStr.includes('Winner')) {
      console.log('  ✅ Found result data');
    }

    // Search for road/history data
    if (jsonStr.includes('road') || jsonStr.includes('Road') ||
        jsonStr.includes('history') || jsonStr.includes('History')) {
      console.log('  ✅ Found road/history data');
    }

    // Deep search for card properties
    const searchPatterns = [
      'rank', 'suit', 'value', 'poker', 'card',
      'playerCard', 'bankerCard', 'dealerCard',
      'firstCard', 'secondCard', 'thirdCard'
    ];

    searchPatterns.forEach(pattern => {
      const regex = new RegExp(pattern, 'i');
      if (regex.test(jsonStr)) {
        console.log(`  🔍 Contains: ${pattern}`);
      }
    });
  });

  // Analyze card events
  console.log('\n' + '='.repeat(70));
  console.log('📊 Card Events Analysis\n');

  if (findings.cardEvents.length > 0) {
    console.log(`✅ Found ${findings.cardEvents.length} card-related events`);
    
    // Group by event type
    const eventTypes = {};
    findings.cardEvents.forEach(e => {
      if (!eventTypes[e.eventType]) {
        eventTypes[e.eventType] = [];
      }
      eventTypes[e.eventType].push(e);
    });

    console.log('\nEvent Types:');
    Object.keys(eventTypes).forEach(type => {
      console.log(`  ${type}: ${eventTypes[type].length} events`);
    });

    // Show sample event
    console.log('\n📋 Sample Card Event:');
    const sample = findings.cardEvents[0];
    console.log(JSON.stringify(sample.fullEvent, null, 2));

    // Save all card events
    const eventsPath = path.join(__dirname, 'card-events-found.json');
    fs.writeFileSync(eventsPath, JSON.stringify(findings.cardEvents, null, 2));
    console.log(`\n💾 Saved all card events to: card-events-found.json`);
  } else {
    console.log('❌ No card events found in API responses');
    console.log('\n⚠️  Card details likely require:');
    console.log('   1. WebSocket real-time connection');
    console.log('   2. Different API endpoint');
    console.log('   3. Browser DevTools live capture');
  }

  console.log('\n' + '='.repeat(70));

  return findings;
}

searchCardDetails();

# 🔍 WebSocket Analysis Report - Card Details Investigation

**Analysis Date**: 2026-03-28 19:30 (UTC+7)  
**Source**: 11 HAR files from s1 folder  
**Objective**: Find WebSocket endpoints and card details for real-time data collection

---

## 📊 Executive Summary

**Status**: ⚠️ **WebSocket Messages NOT Found in HAR Files**

**Key Findings**:
- ✅ WebSocket library detected (`webSocket.js`)
- ✅ Card events detected (`GP_ONE_CARD_DRAWN`)
- ❌ No WebSocket upgrade requests in HAR files
- ❌ No WebSocket message frames captured
- ❌ No actual card data (rank/suit) in API responses

**Conclusion**: Card details require **real-time WebSocket connection** or **browser DevTools** for live capture.

---

## 🔬 Detailed Findings

### 1. WebSocket Library Detection

**Found**: WebSocket client library in use
```
URL: https://sfcdf.vctrf.com/js/util/webSocket.js?v=2026032508
Domain: sfcdf.vctrf.com
```

**Functions Detected**:
- `connect()` - WebSocket connection
- `onmessage()` - Message handler
- `setState()` - State management
- `retryHandler()` - Reconnection logic

**Note**: Domain changed from `sfcdf.jzv7r.com` to `sfcdf.vctrf.com`

### 2. API Endpoints Discovered

**Total API Calls Analyzed**: 351 requests across 11 HAR files

**Key Endpoints**:

| Endpoint | Count | Contains |
|----------|-------|----------|
| `queryWebGameHallDatas` | 11 | Dealer, Bet Limits |
| `queryInitWebGameHall` | 22 | Dealer, Card Events |
| `queryWebGameHallRoad` | 185 | Road/History Data |
| `queryWebGameHallInformation` | 122 | Dealer, Bet Limits |
| `queryGameHallActiveBetLimit` | 11 | Bet Limits |

### 3. Card Events Found

**Event Type**: `GP_ONE_CARD_DRAWN`  
**Count**: 7 events detected

**Sample Event**:
```json
{
  "dealerId": "Chilly/Thailand/1501727",
  "deliverTime": 1774700881513,
  "eventType": "GP_ONE_CARD_DRAWN",
  "tableID": 1005,
  "gameRound": 12,
  "gameShoe": 20603,
  "iTime": 24,
  "roundStartTime": 1774700846553,
  "shuffle": 0,
  "timestamp": 1774700881712
}
```

**Analysis**:
- ✅ Indicates card is being drawn
- ✅ Contains timing information
- ❌ **Missing**: Card rank (A, 2, 3, ..., K)
- ❌ **Missing**: Card suit (♠, ♥, ♦, ♣)
- ❌ **Missing**: Player vs Banker designation

### 4. Domains Identified

```
1. bpweb.gffend.com - Monitoring/Speed test
2. bpcdf.tgmeq.com - CDN/Assets
3. sfcdf.vctrf.com - Main game server
4. e99084eacd1a.tcuuxrn.com - Image CDN
5. web.analysiscloud.info - Analytics
```

### 5. Data Currently Available via API

**✅ Successfully Collected**:
- Dealer information (name, ID, image)
- Bet limits (min/max for all positions)
- Table status and game state
- Round numbers and shoe numbers
- Road/history patterns

**❌ NOT Available in API**:
- Individual card details (rank/suit)
- Card-by-card sequence
- Real-time card drawing events with card data

---

## 🚫 Why WebSocket Messages Are Missing

### HAR File Limitations

1. **HTTP Only**: HAR files primarily capture HTTP/HTTPS requests
2. **No Frame Data**: WebSocket frames are not included in standard HAR exports
3. **Timing Issue**: WebSocket connection may occur before/after HAR recording
4. **Browser Limitation**: Chrome DevTools HAR export doesn't include WebSocket payloads by default

### Evidence

- ❌ No `Upgrade: websocket` headers found
- ❌ No `Sec-WebSocket-*` headers found
- ❌ No `ws://` or `wss://` URLs found
- ❌ No `_webSocketMessages` field in HAR entries

---

## 💡 Recommendations

### Option 1: Browser DevTools Live Capture (Recommended)

**Steps**:
1. Open Chrome DevTools → Network tab
2. Filter by "WS" (WebSocket)
3. Connect to game and observe WebSocket traffic
4. Capture message samples manually
5. Document message format

**Pros**:
- ✅ See actual WebSocket messages
- ✅ Real-time card data
- ✅ Complete message format

**Cons**:
- ⚠️ Manual process
- ⚠️ Requires active game session

### Option 2: Reverse Engineer WebSocket Client

**Steps**:
1. Download `webSocket.js` from server
2. Analyze connection logic
3. Identify WebSocket URL and parameters
4. Replicate connection in Node.js

**Pros**:
- ✅ Automated approach
- ✅ Can integrate with collector

**Cons**:
- ⚠️ Requires code analysis
- ⚠️ May need authentication tokens

### Option 3: Use Existing API Data (Current Approach)

**Steps**:
1. Continue using HTTP API endpoints
2. Poll for game state updates
3. Infer card results from game outcomes
4. Skip individual card details

**Pros**:
- ✅ Already working
- ✅ No WebSocket complexity
- ✅ Dealer and bet limits collected

**Cons**:
- ❌ No individual card data
- ❌ Not real-time card-by-card

---

## 🛠️ Implementation Guide

### If WebSocket URL is Found

```javascript
const WebSocket = require('ws');

// Example WebSocket client
const ws = new WebSocket('wss://sfcdf.vctrf.com/ws/game', {
  headers: {
    'Cookie': 'JSESSIONID=YOUR_SESSION_ID',
    'Origin': 'https://sfcdf.vctrf.com'
  }
});

ws.on('open', () => {
  console.log('WebSocket connected');
  
  // Subscribe to table updates
  ws.send(JSON.stringify({
    type: 'subscribe',
    tableId: 1005
  }));
});

ws.on('message', (data) => {
  const message = JSON.parse(data);
  
  if (message.type === 'CARD_DRAWN') {
    console.log('Card:', {
      rank: message.rank,
      suit: message.suit,
      player: message.player // 'PLAYER' or 'BANKER'
    });
    
    // Save to database
    saveCardToDatabase(message);
  }
});

ws.on('error', (error) => {
  console.error('WebSocket error:', error);
});

ws.on('close', () => {
  console.log('WebSocket closed, reconnecting...');
  setTimeout(connect, 5000);
});
```

### Database Integration

```javascript
async function saveCardToDatabase(cardData) {
  await pool.query(`
    UPDATE baccarat_rounds
    SET 
      player_card1_rank = ?,
      player_card1_suit = ?,
      banker_card1_rank = ?,
      banker_card1_suit = ?
    WHERE table_id = ? AND round_number = ?
  `, [
    cardData.playerCard1Rank,
    cardData.playerCard1Suit,
    cardData.bankerCard1Rank,
    cardData.bankerCard1Suit,
    cardData.tableId,
    cardData.roundNumber
  ]);
}
```

---

## 📋 Next Steps

### Immediate Actions

1. **Download WebSocket Library**
   ```bash
   curl https://sfcdf.vctrf.com/js/util/webSocket.js?v=2026032508 -o webSocket.js
   ```

2. **Analyze WebSocket Code**
   - Find WebSocket URL
   - Identify connection parameters
   - Document message format

3. **Test with Browser DevTools**
   - Open game in browser
   - Monitor WebSocket tab
   - Capture sample messages

### Future Development

1. **Phase 1**: Manual WebSocket analysis (1-2 hours)
2. **Phase 2**: Implement Node.js WebSocket client (2-3 hours)
3. **Phase 3**: Integrate with database (1 hour)
4. **Phase 4**: Testing and deployment (1 hour)

**Total Estimated Time**: 5-7 hours

---

## 📁 Files Generated

1. `analyze-websocket-har.js` - HAR file analyzer
2. `extract-api-responses.js` - API response extractor
3. `search-card-details.js` - Card data searcher
4. `websocket-har-analysis.json` - Detailed analysis data
5. `card-events-found.json` - All card events
6. `api-samples/*.json` - Sample API responses
7. `WEBSOCKET-FINDINGS.md` - This report

---

## 🎯 Conclusion

### What We Know

✅ **Working**:
- Dealer information collection (78% coverage)
- Bet limits collection (100% coverage)
- Game state tracking
- Road/history patterns

❌ **Not Working**:
- Individual card details (rank/suit)
- Real-time card-by-card updates

### What We Need

To collect card details, we need **ONE** of the following:

1. **WebSocket URL and message format** (from browser DevTools)
2. **Different API endpoint** that returns card data
3. **Accept limitation** and use existing data only

### Recommendation

**Short-term**: Continue with current implementation (dealer + bet limits)  
**Long-term**: Investigate WebSocket using browser DevTools when time permits

The database schema is **already prepared** for card details (14 columns ready), so when WebSocket is implemented, integration will be straightforward.

---

**Report Generated**: 2026-03-28 19:30 (UTC+7)  
**Status**: Analysis Complete  
**Next Action**: Await decision on WebSocket implementation approach

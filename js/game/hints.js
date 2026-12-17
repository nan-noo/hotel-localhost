// 룸서비스(힌트) 내용. 2026-12-16 사용자 피드백("힌트를 못 알아먹겠다")으로 그림만 있던 힌트를 바꿈.
// 방마다 "지금 막힌 단계(stage)"를 고르고, 단계마다 3단계 힌트를 준다.
//   say   : 지배인이 하는 말(한두 문장). 1 = 어디를 볼지, 2 = 무엇을 할지, 3 = 거의 답 + 대체 도구
//   focus : 장면에서 빛나게 할 물체 이름(1단계에서 실제 물건이 반짝인다). 카드에는 그 물건의 사진을 보여 준다
//   art   : 카드 그림. keys(키보드), browser(브라우저 윗부분에서 강조할 곳), wheel, drag, wifi, tool …
// 키 이름 'mod'는 맥에서는 ⌘, 그 밖에서는 Ctrl로 그린다.
// "공사중"이라는 낱말은 여기(대사 = DOM)에 쓰지 않는다.
(function () {
  var H = window.H;
  H.hintBook = {
    lobby: {
      stages: {
        go: [
          { focus: 'toHall', say: '객실은 오른쪽 복도에 있습니다. 불이 켜져 있죠?' },
          { focus: 'toHall', art: { click: 'toHall' }, say: '복도 입구를 눌러서 들어가세요.' },
          { say: '제가 모셔다드리죠.', action: 'goHall' }
        ],
        last: [
          { focus: 'ledger', say: '숙박부를 다시 보시죠. 도장이 안 찍힌 줄이 하나 있습니다.' },
          { focus: 'ledger', say: '다른 줄은 전부 손님 성함이었는데… 그 줄만 아닐 리가요.' },
          { say: '복도로 가시죠. 빈 벽 앞까지 모셔다드리겠습니다.', action: 'goWall' }
        ],
        // 손님이 다 나간 뒤(404 뒤, 엔딩 전): 현관. 대사 사용자 확인(2026-12-16)
        leave: [
          { focus: 'entrance', say: '손님이 모두 나가셨습니다. 약속대로 저 문도 열립니다.' },
          { focus: 'entrance', art: { click: 'entrance' }, say: '왼쪽 현관을 눌러 나가시면 됩니다.' },
          { say: '제가 문을 열어 드리죠.', action: 'goOut' }
        ]
      }
    },
    hall: {
      stages: {
        walk: [
          { art: { wheel: true }, say: '마우스 휠을 굴리면 앞으로 걸어갑니다. 불이 켜진 방에만 들어갈 수 있어요.' },
          { focus: 'openDoor', art: { click: 'openDoor' }, say: '불 켜진 방의 문을 누르세요.' },
          { say: '가까운 방 앞까지 모셔다드리죠.', action: 'goOpenDoor' }
        ],
        // 손님이 다 나간 뒤: 로비로. 대사 사용자 확인(2026-12-16)
        out: [
          { focus: 'toLobby', say: '손님은 모두 나가셨습니다. 로비로 돌아가 보시죠.' },
          { focus: 'toLobby', art: { click: 'toLobby' }, say: '복도 맨 앞 로비 표지판을 누르세요.' },
          { say: '로비로 모셔다드리죠.', action: 'goLobby' }
        ],
        find: [
          { art: { ledger404: true }, say: '숙박부의 남은 한 줄. 다른 줄은 다 손님 성함이던데, 이분도 성함 아닐까요?' },
          { art: { keys: ['mod', 'F'] }, say: '눈으로는 못 찾겠습니다. 브라우저한테 그 성함을 찾아 달라고 해 보세요.' },
          { say: '벽에 달린 빈칸에 손님 성함을 직접 적으셔도 됩니다.', tool: true }
        ]
      }
    },
    '403': {
      stages: {
        read: [
          { focus: 'notice', say: '암호는 저 금지 안내문 안에 있습니다. 눈으로만 읽으면 안 보여요.' },
          { focus: 'notice', art: { keys: ['mod', 'A'], drag: 'notice' }, say: '안내문을 마우스로 쭉 긁어 보세요. 전체 선택도 좋고요.' },
          { focus: 'notice', say: '깜빡이는 글자만 순서대로 읽으세요. 그게 암호입니다. 문을 누르고 적으시면 돼요.', tool: true }
        ]
      }
    },
    '409': {
      stages: {
        knob: [
          { focus: 'wardrobe', say: '구멍은 둘인데 손잡이는 하나뿐이네요. 이 방은 뭐든 두 개씩이던데.' },
          { focus: 'knob', art: { keys: ['mod', 'C', 'then', 'mod', 'V'] }, say: '손잡이를 눌러 고른 다음, 복사해서 붙여 넣어 보세요.' },
          { say: '도장을 하나 놓고 갈게요. 손잡이를 눌러 고른 다음 도장을 누르면, 똑같은 손잡이가 하나 더 생깁니다.', tool: true }
        ],
        plug: [
          { focus: 'wardrobe', say: '손잡이가 둘이 됐네요. 이제 제자리를 찾아 줄 차례입니다.' },
          { focus: 'wardrobe', art: { dragTo: ['knob', 'wardrobe'] }, say: '손잡이를 끌어다 옷장 구멍에 하나씩 꽂으세요.' },
          { focus: 'wardrobe', say: '왼쪽 구멍에 하나, 오른쪽 구멍에 하나. 그거면 됩니다.' }
        ]
      }
    },
    '304': {
      stages: {
        seed: [
          { focus: 'calendar', say: '저 달력을 누르면 한 장씩 뜯기면서 세월이 갑니다. 끝까지 뜯어 보세요.' },
          { focus: 'drawer', say: '2026년이 되면 서랍 자물쇠가 다 삭아 있습니다. 서랍을 눌러 보세요.' },
          { focus: 'drawer', say: '달력을 2026년이 될 때까지 누른 다음, 서랍을 눌러 씨앗을 꺼내세요.' }
        ],
        // 이미 2026년(달력 마지막 장)인데 씨앗이 없을 때
        drawer: [
          { focus: 'drawer', say: '2026년이네요. 이맘때면 서랍 자물쇠가 다 삭았을 텐데요.' },
          { focus: 'drawer', art: { click: 'drawer' }, say: '서랍을 눌러 보세요. 삭은 자물쇠는 그냥 부서집니다.' },
          { focus: 'drawer', say: '반짝이는 서랍을 누르세요. 안에 씨앗이 있습니다.' }
        ],
        past: [
          { focus: 'pot', say: '씨앗은 얻었는데 지금 심으면 너무 늦습니다. 20년 전이라면 모를까.' },
          { art: { browser: 'back' }, say: '지나간 시간으로 가고 싶으시면, 브라우저의 뒤로 가기를 눌러 보세요.' },
          { focus: 'frame', say: '벽의 액자 화살표로도 시간을 오갈 수 있게 해 뒀습니다. 씨앗은 2006년 화분에.', tool: true }
        ],
        grow: [
          { focus: 'curtain', say: '심기만 해서는 안 자라죠. 햇빛은 들어오나요?' },
          { focus: 'saw', say: '2006년에 커튼을 열고, 벽의 톱도 녹슬기 전에 챙겨 두세요.' },
          { focus: 'frame', art: { browser: 'forward' }, say: '2006년: 씨앗 심기, 커튼 열기, 톱 챙기기. 그다음 앞으로 가기로 2026년까지.', tool: true }
        ],
        cut: [
          { focus: 'tree', say: '나무가 다 컸네요. 2026년에서요.' },
          { focus: 'tree', art: { browser: 'forward' }, say: '톱을 챙긴 채로 2026년의 나무를 누르세요.' },
          { focus: 'tree', say: '앞으로 가기로 2026년까지 간 다음, 나무를 누르면 됩니다.', tool: true }
        ]
      }
    },
    '301': {
      stages: {
        chase: [
          { focus: 'window', say: '이 방 손님은 방금 이사를 떠났습니다. 창문을 열면 아직 보일지도요.' },
          { art: { windowDrag: true }, say: '새로 뜬 작은 창을 마우스로 끌고 다니세요. 창이 움직이면 바깥 풍경도 움직입니다. 트럭을 따라가 보세요.' },
          { focus: 'window', say: '화면 속에서 끌 수 있는 창을 놓아 드릴게요. 트럭이 멈출 때까지 따라가시면 됩니다.', tool: true }
        ],
        address: [
          { focus: 'window', say: '새집 문패를 보셨죠? #1004. 어디서 많이 본 모양 아닌가요?' },
          { art: { browser: 'address', from: '#301', to: '#1004' }, say: '맨 위 주소창 끝에도 #301이 적혀 있을 겁니다. 그걸 새집 주소로 고치고 엔터.' },
          { say: '쪽지에 적어 드릴게요. 누르시면 바로 그 집으로 갑니다.', tool: true }
        ]
      }
    },
    '1004': {
      stages: {
        early: [
          { say: '아직 이삿짐이 도착하지 않았나 봅니다. 트럭이 잘 가고 있는지 301호 창문으로 보고 오세요.' },
          { art: { windowDrag: true }, say: '301호 창문을 열고, 트럭을 끝까지 따라가세요.' },
          { say: '301호로 돌아가시죠.', action: 'go301' }
        ],
        ring: [
          { focus: 'doorbell', say: '남의 집에 왔으면 초인종부터 눌러야죠.' },
          { focus: 'doorbell', art: { click: 'doorbell' }, say: '문 옆 초인종을 누르세요.' },
          { focus: 'doorbell', say: '반짝이는 게 초인종입니다.' }
        ]
      }
    },
    '408': {
      stages: {
        shy: [
          { focus: 'bed', say: '오지연 손님은 부끄럼이 많아서, 누가 보고 있으면 절대 안 움직입니다.' },
          { art: { browser: 'tabs' }, say: '다른 탭을 열고 잠깐 딴 데를 보세요. 이 탭 제목에 소식이 올라옵니다.' },
          { say: '안대를 드릴게요. 쓰고 계시는 동안에는 손님이 움직입니다.', tool: true }
        ],
        chair: [
          { focus: 'chair', say: '쿵 소리 들으셨어요? 가는 길에 뭐가 있나 봅니다.' },
          { focus: 'chair', art: { drag: 'chair' }, say: '의자를 끌어서 길 밖으로 치워 주세요.' },
          { focus: 'chair', say: '반짝이는 의자를 누른 채로 옆으로 끌면 됩니다.' }
        ],
        catch: [
          { focus: 'bell', say: '이번엔 초인종까지 갈 겁니다. 손에 들었을 때 딱 돌아오셔야 해요.' },
          { art: { browser: 'tabs', title: '딩동!' }, say: '다른 탭에서 이 탭 제목을 지켜보다가, 딩동! 이 뜨면 바로 돌아오세요.' },
          { say: '안대를 쓰고 기다리다가, 딩동! 이 보이면 바로 벗으세요.', tool: true }
        ]
      }
    },
    '413': {
      stages: {
        latch: [
          { focus: 'bubble', say: '저 깨알 같은 게 말풍선입니다. 문에 달린 빗장도 깨알만 하고요.' },
          { art: { keys: ['mod', '+'] }, say: '안 보이면 키워야죠. 브라우저 화면을 확대해 보세요. 그리고 빗장을 누르세요.' },
          { say: '돋보기를 놓고 갈게요. 큰 렌즈로 키우고, 빗장을 누르세요.', tool: true }
        ],
        shrink: [
          { focus: 'frame', say: '빗장은 풀렸네요. 이번엔 짐이 문보다 큽니다.' },
          { art: { keys: ['mod', '−'] }, say: '이번엔 반대로, 브라우저 화면을 작게 줄여 보세요. 원래보다 더 작게요.' },
          { say: '작은 렌즈를 쓰시면 짐이 줄어듭니다. 문을 통과할 때까지요.', tool: true }
        ]
      }
    },
    '451': {
      stages: {
        photo: [
          { focus: 'paper', say: '책상 위 서류에 까만 줄이 그어져 있죠. 긁으면 읽힙니다.' },
          { focus: 'printer', art: { keys: ['mod', 'P'] }, say: '그분은 종이에만 찍힙니다. 프린터를 누르고 미리보기를 잘 보세요. 진짜로 뽑지는 않으셔도 돼요.' },
          { say: '즉석 사진기를 빌려드릴게요. 찍으면 사진이 바로 나옵니다.', tool: true }
        ],
        spot: [
          { say: '사진에서 본 그 자리를 이 방에서 그대로 눌러 보세요.' },
          { focus: 'printer', say: '틀리면 자리를 옮기십니다. 다시 찍고, 이번엔 곧장 그 자리를 누르세요.' },
          { say: '즉석 사진기로 찍고, 사진 속 손님이 숨은 물건을 누르면 됩니다.', tool: true }
        ]
      }
    },
    '503': {
      stages: {
        live: [
          { focus: 'router', say: '전등을 빼야 하는데 전기가 흐르네요. 전선이 어디로 가는지 따라가 보세요.' },
          // 방송 중에는 인터넷을 끊기 어렵다: 2단계에서 두꺼비집(대체 도구)을 함께 열고 가리킨다(2026-12-16 사용자 결정)
          { focus: 'breaker', art: { wifi: 'off', browser: 'reload' }, say: '저 공유기가 꺼지면 이 방도 꺼집니다. 인터넷을 잠깐 끊거나 새로고침하세요. 끊기 곤란하면 두꺼비집을 열어 뒀어요.', tool: true },
          { focus: 'breaker', art: { click: 'breaker' }, say: '두꺼비집을 누르세요. 잠깐 깜깜해지면 그때 전등을 빼면 됩니다.', tool: true }
        ],
        dark: [
          { say: '깜깜할 때만 보이는 게 있죠. 천장을 보세요.' },
          { say: '별이 세 개 모인 쪽 아래에 있는 전등이 빠집니다. 여러 번 눌러 돌리세요.' },
          { focus: 'bulb0', say: '맨 왼쪽 전등입니다. 빠질 때까지 누르세요.' }
        ],
        reboot: [
          { focus: 'router', say: '전등은 챙기셨네요. 이제 다시 켤 차례입니다.' },
          { art: { wifi: 'on' }, say: '끊었던 와이파이나 인터넷 연결을 다시 이어 주세요. 껐다 켜면 대개 낫습니다.' },
          { focus: 'breaker', say: '두꺼비집을 올리셔도 됩니다.', tool: true }
        ]
      }
    },
    '404': {
      stages: {
        plan: [
          { focus: 'blueprint', say: '손님들이 두고 가신 물건, 왜 모으나 했더니. 저기 설계도가 있네요.' },
          { focus: 'blueprint', art: { click: 'blueprint' }, say: '설계도를 눌러 펼쳐 보세요.' },
          { focus: 'blueprint', say: '반짝이는 종이가 설계도입니다.' }
        ],
        build: [
          { focus: 'parts', say: '책상 위 부품을 벽의 점선에 맞춰 보세요. 큰 것부터요.' },
          { focus: 'parts', art: { dragTo: ['parts', 'site'] }, say: '문틀이 먼저, 그다음이 문짝입니다. 나머지는 아무거나 끌어다 붙이세요.' },
          { focus: 'parts', say: '누르기만 해도 붙게 해 드릴게요.', tool: true }
        ],
        open: [
          { focus: 'door', say: '다 됐네요. 문은 열라고 있는 거죠.' },
          { focus: 'door', art: { click: 'door' }, say: '문을 누르세요.' },
          { focus: 'door', say: '처음 들어올 때 하신 것처럼요.' }
        ]
      }
    },
    '418': {
      stages: {
        tea: [
          { focus: 'teapot', say: '여기는 풀 게 없습니다. 차나 한잔 하고 가세요.' },
          { focus: 'teapot', say: '주전자를 눌러 보세요. 김이 서리면 손가락으로 그려도 됩니다.' },
          { say: '정말로 아무것도 없습니다. 차가 식기 전에 드세요.' }
        ]
      }
    }
  };
})();

// ---------- 정적 버전 힌트를 화면에 붙이는 부분 ----------
// 카드 그리기·사진·focus 찾기는 엔진 js/engine/hintcard.js(서버 버전과 같이 씀). 여기는 이 게임에만 있는 것.
(function () {
  'use strict';
  var H = window.H;
  var T = H.hintcard.tools;

  // 방마다 hintBook의 focus 이름 → 장면 물체 이름이 다른 곳
  var ALIAS = H.hintAlias = {
    '409': { wardrobe: 'kind:wardrobe', knob: 'kind:knob' },
    '408': { bell: 'bell' },
    '413': { frame: 'bigFrame' },
    '451': { paper: 'docPaper' },
    '404': { parts: 'prefix:p_', door: 'door404', site: 'door404' },
    '304': { tree: 'trunkLow' }
  };
  // 지금 방의 힌트 묶음
  H.hintSource = function (id, ctx, key) {
    var book = H.hintBook[id]; if (!book || !ctx) return null;
    var info = { state: ctx.state || {}, remaining: H.hotel.remaining(), rooms: { '301': H.game.roomState('301') } };
    if (id === 'hall') info.find = !!(H.hooks.hallHints && (function () { try { return H.hooks.hallHints(); } catch (e) { return null; } })());
    // 409: 보이는 손잡이 수(구멍에 꽂힌 것도 보이는 손잡이로 센다)
    if (id === '409') { var c = 0; H.scene.root.walk(function (n) { if (n.data && n.data.kind === 'knob' && H.isVisible(n)) c++; }); info.knobs = c; }
    if (id === '304') info.year = H.nav.sub;
    if (id === '503') { var am = H.scene.ambient; info.dark = (Array.isArray(am) ? (am[0] + am[1] + am[2]) / 3 : am) < 0.1; }
    var stage = H.logic.hints.stage(id, info);
    var steps = stage && book.stages[stage];
    if (!steps) return null;
    return { key: key || id, stage: stage, steps: steps };
  };

  // 힌트가 해 주는 일
  H.hintActions = {
    goHall: function () { if (H.lobby && H.lobby.goHall) H.lobby.goHall(); else H.go('hall'); },
    goWall: function () { H.go('hall', { focus: 'wall' }); },
    goOpenDoor: function () { if (H.hall && H.hall.walkToOpen) H.hall.walkToOpen(); },
    go301: function () { H.go('301'); },
    goOut: function () { if (H.lobby && H.lobby.leaveHotel) H.lobby.leaveHotel(); },
    goLobby: function () { H.go('lobby'); }
  };

  // 404호 숙박부 그림(이 게임 전용)
  function drawLedger404(c, x, y, w, h, t, pal) {
    var blink = T.blink;
    var lc = H.hotel.ledgerCanvas({ highlight: blink(t, 1.6) ? lastRow() : null });
    var k = Math.min(w / 216, h / 196);
    c.imageSmoothingEnabled = false;
    c.drawImage(lc, 0, 0, 216, 196, x + (w - 216 * k) / 2, y + (h - 196 * k) / 2, 216 * k, 196 * k);
  }
  function lastRow() { var rows = H.progress.ledger(H.hotel.state()); var r = rows.filter(function (x) { return !x.out; }); return r.length ? r[r.length - 1].room : null; }

  H.hintcard.art('ledger404', drawLedger404);
})();

# Android 검색 및 복구 흐름

Android용 Spotify(SM-G973F, 9.0.64.608)에서 여러 단계 검색, 필터 칩, 미니 플레이어 상태 또는 뒤로 탐색이 오래된 화면 트리, 오버레이, 스와이프 루프를 만나면 이 가이드를 사용합니다.

## 접근성 및 화면 트리 특성

- 하단 탐색에는 Home, Search, Your Library, Premium, Create 다섯 개 탭이 있습니다. 뒤로 탐색한 뒤 스크롤하기 전에 활성 탭 라벨을 다시 확인합니다.
- 미니 플레이어 접근성 라벨은 곡 텍스트에 Connect to a device와 Play 또는 Pause 컨트롤을 이어 붙일 수 있습니다. 재생 상태는 텍스트만 보지 말고 컨트롤 상태로 확인합니다.
- 콜드 및 웜 스크레이프는 reachedEnd: true인 단일 화면 읽기를 반환하면서도 반대 방향 스와이프 델타(-1734>0 및 1734>0)로 계속 오가는 상태일 수 있습니다. 한 번 반전되면 스크롤을 멈추고 현재 뷰를 다시 읽습니다.

## 여러 단계 검색 및 필터 칩

1. 라벨로 Search를 탭하고 검색 입력란 포커스가 안정될 때까지 기다린 뒤 입력하고 제출합니다.
2. Songs, Artists, Albums, Playlists, Podcasts 칩을 탭하기 전에 결과 섹션 헤더가 렌더링되었는지 확인합니다.
3. 프로모션 시트나 오버레이가 탭을 가로채면 명시적 라벨이나 닫기 컨트롤로 닫은 뒤 다시 시도하기 전에 한 번 다시 스크레이프합니다.

## 복구 및 제한

- 뒤로 탐색이 예상하지 못한 화면에 도착하면 다른 스와이프를 보내기 전에 활성 하단 바 탭을 다시 확인합니다.
- 로그인, 재생 기기 전환, 플레이리스트 편집, 체험 시작 전에는 사용자 확인을 요청합니다.

## Android 15 (Spotify 9.2.6) 참고

실제 휴대폰(Samsung SM-S9310, Android 15, Spotify 9.2.6.2785, 로그인 상태)에서 읽기 전용으로 확인했습니다(`verification.json` 참고):

- 하단 탐색의 5개 탭은 `com.spotify.music:id/navigation_bar` 안에 `"Home, Tab 1 of 5"`, `"Search, Tab 2 of 5"`, `"Your Library, Tab 3 of 5"`, `"Premium, Tab 4 of 5"`, `"Create, Tab 5 of 5"` 설명을 노출합니다.
- 미니 플레이어(`com.spotify.music:id/now_playing_bar_layout`)는 별도의 하위 컨트롤인 `track_info_view_title`, `track_info_view_subtitle`, `"Connect to a device. Opens the devices menu"`, `add_to_button`, `com.spotify.music:id/play_pause_button`(`desc: "Play"` 또는 `"Pause"`)을 노출합니다.
- Search 결과에서 `Content filters` 줄(`All`, `Artists`, `Songs`, `Videos`, `Profiles`, `Playlists`)은 활성 칩(예: `Songs`) 옆에 `"Clear filter selection"` 버튼을 추가합니다. 필터가 적용된 결과에서 뒤로를 누르면 5개 탭 바가 보이는 Search 첫 화면(`"What do you want to listen to?"`)으로 돌아갑니다.

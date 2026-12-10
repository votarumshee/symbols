const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function leaderboardScreen(board){
 return `<section class="v2-page"><button class="quiet" data-nav="home">На главную</button><h1>Рейтинг</h1><p>Сначала звание, затем опыт. Опыт продолжает расти и после максимального звания.</p><button class="choice" id="refresh-ranking">Обновить</button>${board?.self?`<p>Твоё место: <strong>${esc(board.self.place)}</strong> · ${esc(board.self.xp)} опыта</p>`:''}<ol class="ranking-list">${(board?.players??[]).map(p=>`<li><strong>№ ${esc(p.place)} · ${esc(p.nick)}</strong><span>${esc(p.rank?.name??'Без звания')} · ${esc(p.xp)} опыта</span></li>`).join('')}</ol></section>`;
}

'use strict';

const byId = id => document.getElementById(id);
const language = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'ru';
const ui = window.CIVIL_ATLAS_LOCALES[language];
const copy = {
 ru: {
  heading: 'Источники классификации',
  method: 'По каждой юрисдикции приведены источники и основание классификации. При наличии российского исследования, которое охватывает эту юрисдикцию, оно указано в записи. Для материалов без подтверждённой открытой лицензии дана ссылка.',
  differences: 'Только записи с расхождениями',
  count: n => `Найдено записей: ${n}`,
  source: 'Основание',
  noSource: 'Подтверждённый источник классификации пока не найден.',
  editorial: 'Редакционное сопоставление с источниками',
  direct: 'Классификация указана в исследовании',
  archiveBasis: 'Классификация по архивному описанию',
  shared: 'Традиция страны в целом',
  unclassified: 'Недостаточно данных',
  difference: 'Расхождение или разный предмет классификации',
  openWork: 'Открытая лицензия',
  archive: 'Архивный справочник',
  linkOnly: 'Справочная ссылка',
  license: 'Лицензия редакционной адаптации',
  unavailable: 'Не удалось загрузить список источников.'
 },
 en: {
  heading: 'Classification sources',
  method: 'Each jurisdiction lists the sources and basis for its classification. The entry cites Russian scholarship where it covers the jurisdiction. Materials without a verified open licence are linked for reference.',
  differences: 'Show differences only',
  count: n => `${n} entries found`,
  source: 'Evidence',
  noSource: 'A source confirming the classification has yet to be identified.',
  editorial: 'Editorial assessment based on the cited sources',
  direct: 'Classification stated in the cited study',
  archiveBasis: 'Classification based on an archived profile',
  shared: 'Country-level tradition',
  unclassified: 'Insufficient evidence',
  difference: 'Different conclusions or scope of classification',
  openWork: 'Open licence',
  archive: 'Archived reference',
  linkOnly: 'Reference link',
  license: 'Editorial adaptation licence',
  unavailable: 'Could not load the source list.'
 }
}[language];
const familyLabels = {
 civil: 'familyCivil', common: 'familyCommon', mixed: 'familyMixed',
 islamic: 'familyIslamic', customary: 'familyCustomary', canon: 'familyCanon',
 uncertain: 'familyUncertain'
};
const componentLabels = {
 civil: 'componentCivil', common: 'componentCommon', islamic: 'componentIslamic',
 customary: 'componentCustomary', jewish: 'componentJewish', canon: 'componentCanon',
 hindu: 'componentHindu', buddhist: 'componentBuddhist'
};
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, symbol =>
 ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[symbol]);
const normalize = value => String(value ?? '').toLocaleLowerCase().replace(/ё/g, 'е')
 .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const search = byId('evidenceSearch');
const differences = byId('evidenceDifferences');
const list = byId('evidenceEntries');
const cacheVersion = '20261208-language-label';

function sourceHTML(source) {
 const licence = source.license && source.licenseUrl;
 const type = source.id.startsWith('fb-') ? copy.archive : licence ? copy.openWork : copy.linkOnly;
 const licenseLink = licence ? ` · <a href="${escapeHTML(source.licenseUrl)}">${escapeHTML(source.license)}</a>` : '';
 return `<li><a href="${escapeHTML(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(source.title)}</a>
   <small>${escapeHTML(type)}${licenseLink}</small></li>`;
}

function rowHTML(entry, sources, reviews) {
 const name = entry.labels[language];
 const {family} = entry;
 const review = reviews[entry.id];
 const familyName = ui[familyLabels[family.family]] || ui.familyUncertain;
 const components = family.family === 'mixed' ? family.components.map(id => ui[componentLabels[id]]).join(' · ') : '';
 const sourceLinks = family.sourceIds.map(id => sources.get(id)).filter(Boolean);
 const onlyArchive = sourceLinks.length && sourceLinks.every(source => source.id.startsWith('fb-'));
 const basis = copy[review?.basis] || {
  'shared-tradition': copy.shared, unclassified: copy.unclassified
 }[family.classificationBasis] || (onlyArchive ? copy.archiveBasis : copy.editorial);
 const directLink = `./?lang=${language}#${encodeURIComponent(entry.id)}`;
 const note = family[language === 'ru' ? 'note' : 'noteEn'];
 const reviewText = review?.[language];
 return `<details class="evidence-entry" id="${escapeHTML(entry.id)}">
  <summary><strong>${escapeHTML(name)}</strong><span>${escapeHTML(familyName)}</span></summary>
  <div class="evidence-body">
   ${components ? `<p>${escapeHTML(components)}</p>` : ''}
   <p class="evidence-basis">${escapeHTML(basis)}</p>
   ${review?.difference ? `<p class="evidence-difference"><strong>${escapeHTML(copy.difference)}</strong></p>` : ''}
   ${reviewText || note ? `<p>${escapeHTML(reviewText || note)}</p>` : ''}
   ${sourceLinks.length ? `<ul aria-label="${escapeHTML(copy.source)}">${sourceLinks.map(sourceHTML).join('')}</ul>` :
    `<p>${escapeHTML(copy.noSource)}</p>`}
   <a class="evidence-atlas-link" href="${directLink}">${escapeHTML(ui.atlas)}</a>
  </div>
 </details>`;
}

async function start() {
 document.documentElement.lang = language;
 document.title = `${copy.heading} · Civil Atlas`;
 byId('evidenceHome').href = `./?lang=${language}`;
 byId('evidenceHeading').textContent = copy.heading;
 byId('evidenceMethod').textContent = copy.method;
 byId('evidenceDifferenceLabel').textContent = copy.differences;
 search.placeholder = ui.comparisonSearch;
 search.setAttribute('aria-label', ui.comparisonSearch);
 const getJSON = async name => {
  const response = await fetch(`${name}.json?v=${cacheVersion}`);
  if (!response.ok) throw new Error(response.status);
  return response.json();
 };
 const [{sources, methodology, reviews}, jurisdictions] = await Promise.all([
  getJSON('families'), getJSON('jurisdictions')
 ]);
 const sourceIndex = new Map(sources.map(source => [source.id, source]));
 const license = byId('evidenceLicenseLink');
 license.textContent = `${copy.license} · ${methodology.license}`;
 license.href = methodology.licenseUrl;
 const rows = jurisdictions
  .slice().sort((a,b) => a.labels[language].localeCompare(b.labels[language], language))
  .map(entry => ({
   entry,
   tokens: normalize([entry.id, entry.labels.ru, entry.labels.en, entry.aliases].join(' ')),
   markup: rowHTML(entry, sourceIndex, reviews)
  }));
 function render() {
  const tokens = normalize(search.value).match(/[\p{L}\p{N}]+/gu) || [];
  const visible = rows.filter(({entry, tokens: names}) =>
   tokens.every(token => names.includes(token)) && (!differences.checked || reviews[entry.id]?.difference));
  list.innerHTML = visible.map(row => row.markup).join('');
  byId('evidenceCount').textContent = copy.count(visible.length);
 }
 function revealLinkedEntry() {
  const target = byId(location.hash.slice(1));
  if (!target?.classList.contains('evidence-entry')) return;
  target.open = true;
  target.scrollIntoView({block:'start'});
 }
 render();
 revealLinkedEntry();
 search.addEventListener('input', render);
 differences.addEventListener('change', render);
 window.addEventListener('hashchange', revealLinkedEntry);
}

start().catch(() => { byId('evidenceCount').textContent = copy.unavailable; });

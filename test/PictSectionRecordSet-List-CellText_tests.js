/*
	RecordSetEscapeText: a list or dashboard cell with no template of its own shows a record's text as text.

	Such a cell is written by the {~ProcessCell:~} tag, which writes the value as HTML: apps keep markup in their
	records and see it drawn. With the option, a name holding <img src=x onerror=...> reads as that. So does the name
	an entity reference is shown by, whether it is plain text, a link or a preview card's trigger, and the ID of a
	reference whose record is gone. A template an app gives a column is written as the app wrote it, either way.
*/

const libBrowserEnv = require('browser-env');

const sinon = require('sinon');
const Chai = require('chai');
const Expect = Chai.expect;

const libPict = require('pict');

const libPictSectionRecordSet = require('../source/Pict-Section-RecordSet.js');

class DoNothingApplication extends libPictSectionRecordSet.PictRecordSetApplication
{
	/**
	 * @param {function} fDone - Callback that finishes the test
	 */
	set testDone(fDone)
	{
		this._testDone = fDone;
	}

	onAfterInitialize()
	{
		this._testDone();
		return super.onAfterInitialize();
	}
}

// Text that would become an element in a cell, or end an attribute it is written into.
const HOSTILE_TEXT = '<img src=x onerror=alert(1)> & "Sons" \'n\' co';

// Author is a record set, so a reference to one is a link. Illustrator is one with a preview card, so a reference to
// one opens the card. Publisher and User are plain entities. Shelf 'S…' is gone.
const ROWS =
{
	Book:
	[
		{
			IDBook: 1, GUIDBook: 'book"1<', Title: `Title ${ HOSTILE_TEXT }`, Blurb: '<em>Loud</em>',
			IDAuthor: 7, IDIllustrator: 3, IDPublisher: 9, CreatingIDUser: 5, IDShelf: `S ${ HOSTILE_TEXT }`,
		},
	],
	Author: [ { IDAuthor: 7, GUIDAuthor: 'author"7<', Name: `Author ${ HOSTILE_TEXT }` } ],
	Illustrator: [ { IDIllustrator: 3, GUIDIllustrator: 'illustrator-3', Name: `Illustrator ${ HOSTILE_TEXT }` } ],
	Publisher: [ { IDPublisher: 9, GUIDPublisher: 'publisher-9', Title: `Publisher ${ HOSTILE_TEXT }` } ],
	User: [ { IDUser: 5, GUIDUser: 'user-5', NameFirst: 'User', NameLast: HOSTILE_TEXT } ],
	Shelf: [],
};

const COLUMNS = [ 'Title', 'IDAuthor', 'IDIllustrator', 'IDPublisher', 'CreatingIDUser', 'IDShelf', 'Blurb' ];

/**
 * A bundled entity schema (as an app manifest hands it over), so no provider fetches /Schema.
 * @param {string} pEntity
 * @return {Record<string, any>}
 */
function buildSchema(pEntity)
{
	const tmpColumns = Object.keys(ROWS[pEntity][0]);
	return {
		title: pEntity, type: 'object', required: [],
		properties: Object.fromEntries(tmpColumns.map((pColumn) => [ pColumn, { type: 'string' } ])),
		MeadowSchema:
		{
			Scope: pEntity, DefaultIdentifier: `ID${ pEntity }`,
			Schema: tmpColumns.map((pColumn) => ({ Column: pColumn, Type: (pColumn === `ID${ pEntity }`) ? 'AutoIdentity' : ((pColumn === `GUID${ pEntity }`) ? 'AutoGUID' : 'String') })),
		},
	};
}

/**
 * @param {string} pEntity
 * @param {Record<string, any>} [pOverrides]
 * @return {Record<string, any>}
 */
function buildRecordSet(pEntity, pOverrides)
{
	return Object.assign(
		{
			RecordSet: pEntity,
			RecordSetType: 'MeadowEndpoint',
			RecordSetMeadowEntity: pEntity,
			RecordSetURLPrefix: '/1.0/',
			RecordSetSchema: buildSchema(pEntity),
		}, pOverrides || {});
}

/**
 * Stand in for the REST API: /1.0/Books… and the like answer ROWS, and one record that is not there answers a 404.
 * @param {any} pPict
 */
function installFakeAPI(pPict)
{
	sinon.stub(Object.getPrototypeOf(pPict.EntityProvider.restClient), 'getJSON').callsFake((pRequest, fCallback) =>
	{
		const tmpURL = (typeof pRequest === 'string') ? pRequest : pRequest.url;
		const [ , tmpEntity, tmpPlural, tmpRest ] = /\/1\.0\/([A-Z][a-z]+?)(s?)(\/.*|$)/.exec(tmpURL);
		const tmpRows = JSON.parse(JSON.stringify(ROWS[tmpEntity]));
		setTimeout(() =>
		{
			if (tmpPlural)
			{
				return fCallback(null, { statusCode: 200 }, tmpRest.startsWith('/Count') ? { Count: tmpRows.length } : tmpRows);
			}
			const tmpRow = tmpRows.find((pRow) => String(pRow[`ID${ tmpEntity }`]) === tmpRest.slice(1));
			return tmpRow ? fCallback(null, { statusCode: 200 }, tmpRow) : fCallback(null, { statusCode: 404 }, { Error: 'Record not Found', StatusCode: 404 });
		}, 0);
	});
}

/**
 * Boot the app on the stand-in API, then hand over to the (async) test body.
 * @param {Record<string, any>} pSettings - More settings for the app.
 * @param {(pPict: any) => Promise<void>} fReady - The test body.
 * @return {Promise<void>}
 */
function withApp(pSettings, fReady)
{
	const _Pict = new libPict(Object.assign(
		{
			Product: 'CellTextTest',
			DefaultRecordSetConfigurations:
			[
				buildRecordSet('Book',
					{
						RecordSetListColumns: COLUMNS.map((pColumn) => ((pColumn === 'Blurb')
							? { Key: pColumn, PictDashboard: { ValueTemplate: '<div class="own-template">{~D:Record.Payload.Blurb~}</div>' } }
							: { Key: pColumn })),
					}),
				buildRecordSet('Author'),
				buildRecordSet('Illustrator'),
			],
			RecordCards: { Illustrator: { Title: 'Name' } },
		}, pSettings));
	_Pict.LogNoisiness = 0;
	installFakeAPI(_Pict);
	const _Application = new DoNothingApplication(_Pict, {});
	_Pict.PictApplication = _Application;
	return new Promise((fResolve, fReject) =>
	{
		_Application.testDone = () => Promise.resolve().then(() => fReady(_Pict)).then(fResolve, fReject);
		_Application.initialize();
	});
}

/**
 * Open a list or dashboard of books, and hand back the one book's cells by column once they are painted.
 * @param {any} pPict
 * @param {string} pScreen - List or Dashboard.
 * @return {Promise<Record<string, any>>}
 */
async function paintedCells(pPict, pScreen)
{
	pPict.providers.RecordSetRouter.navigate(`/PSRS/Book/${ pScreen }`);
	const tmpStop = Date.now() + 1000;
	let tmpCells = [];
	while (tmpCells.length < COLUMNS.length)
	{
		if (Date.now() > tmpStop)
		{
			throw new Error(`The ${ pScreen } did not paint.`);
		}
		await new Promise((fResolve) => setTimeout(fResolve, 5));
		tmpCells = Array.from(document.querySelectorAll('#PRSP_List_Table td'));
	}
	return Object.fromEntries(COLUMNS.map((pColumn, pIndex) => [ pColumn, tmpCells[pIndex] ]));
}

suite
(
	'PictSectionRecordSet List Cell Text',
	() =>
	{
		setup(() =>
		{
			libBrowserEnv({ url: 'http://localhost/' });
			document.body.innerHTML = '<div id="PRSP_Container"></div>';
		});

		teardown(() =>
		{
			sinon.restore();
		});

		for (const tmpScreen of [ 'List', 'Dashboard' ])
		{
			test(
				`${ tmpScreen }: a record's text, and the name of what it refers to, is written as HTML`,
				() => withApp({}, async (pPict) =>
				{
					const tmpCells = await paintedCells(pPict, tmpScreen);
					for (const tmpColumn of [ 'Title', 'IDAuthor', 'IDIllustrator', 'IDPublisher', 'CreatingIDUser' ])
					{
						Expect(tmpCells[tmpColumn].querySelectorAll('img').length).to.equal(1, `${ tmpColumn }: the text's element is drawn.`);
						Expect(tmpCells[tmpColumn].textContent).to.contain(' & "Sons" \'n\' co');
					}
				}));

			test(
				`${ tmpScreen }: with RecordSetEscapeText, a record's text, and the name or ID of what it refers to, reads as text`,
				() => withApp({ RecordSetEscapeText: true }, async (pPict) =>
				{
					const tmpCells = await paintedCells(pPict, tmpScreen);
					const tmpShown = (pColumn) => tmpCells[pColumn].textContent.trim();

					Expect(tmpShown('Title')).to.equal(`Title ${ HOSTILE_TEXT }`);
					Expect(tmpShown('IDAuthor')).to.equal(`Author ${ HOSTILE_TEXT }`);
					Expect(tmpShown('IDIllustrator')).to.equal(`Illustrator ${ HOSTILE_TEXT }`);
					Expect(tmpShown('IDPublisher')).to.equal(`Publisher ${ HOSTILE_TEXT }`);
					Expect(tmpShown('CreatingIDUser')).to.equal(`User ${ HOSTILE_TEXT }`);
					Expect(tmpShown('IDShelf')).to.equal(`S ${ HOSTILE_TEXT }`, 'A reference to a record that is gone shows its ID.');
					Expect(document.querySelectorAll('#PRSP_List_Table img').length).to.equal(0, 'No text of a record may become an element.');
				}));

			test(
				`${ tmpScreen }: with RecordSetEscapeText, a reference is still a link or a card's trigger, and a column's own template is written as it is`,
				() => withApp({ RecordSetEscapeText: true }, async (pPict) =>
				{
					const tmpCells = await paintedCells(pPict, tmpScreen);

					const tmpLink = tmpCells.IDAuthor.querySelector('a');
					Expect(tmpLink.getAttribute('href')).to.equal('#/PSRS/Author/View/author"7<');
					Expect(tmpLink.attributes.length).to.equal(1, 'A GUID may not add attributes to the link.');

					const tmpTrigger = tmpCells.IDIllustrator.querySelector('.psrs-card-trigger');
					Expect(tmpTrigger.getAttribute('onclick')).to.contain(`openCard('Illustrator','3',this)`);
					Expect(tmpTrigger.querySelector('.psrs-card-trigger-icon svg'), 'The trigger keeps its icon.').to.not.equal(null);

					Expect(tmpCells.Blurb.querySelector('.own-template em').textContent).to.equal('Loud');

					const tmpView = document.querySelector('#PRSP_List_Table a[href*="/Book/View/"]');
					Expect(tmpView.getAttribute('href')).to.equal('#/PSRS/Book/View/book"1<');
					Expect(Array.from(tmpView.attributes).map((pAttribute) => pAttribute.name)).to.not.contain('1<"', 'Nor to the link to the record itself.');
				}));

			for (const tmpEscaped of [ false, true ])
			{
				test(
					`${ tmpScreen }: a computed column is written as ${ tmpEscaped ? 'text, with RecordSetEscapeText' : 'HTML' }`,
					() => withApp(
						{
							RecordSetEscapeText: tmpEscaped,
							Manifests: { Computed: { Scope: 'Computed', Title: 'Computed', Descriptors: { Shout: { Hash: 'Shout', Name: 'Shout', PictDashboard: { Equation: 'CONCAT("Book: ", Title)' } } } } },
							DefaultRecordSetConfigurations:
							[
								buildRecordSet('Book', Object.fromEntries([ 'List', 'Dashboard' ].flatMap((pPage) => [ [ `RecordSet${ pPage }ManifestOnly`, true ], [ `RecordSet${ pPage }DefaultManifest`, 'Computed' ], [ `RecordSet${ pPage }Manifests`, [ 'Computed' ] ] ]))),
							],
						}, async (pPict) =>
					{
						pPict.providers.RecordSetRouter.navigate((tmpScreen === 'List') ? '/PSRS/Book/List' : '/PSRS/Book/Dashboard/Computed');
						const tmpStop = Date.now() + 1000;
						while (!document.querySelector('#PRSP_Container table td'))
						{
							Expect(Date.now()).to.be.lessThan(tmpStop, `The ${ tmpScreen } did not paint.`);
							await new Promise((fResolve) => setTimeout(fResolve, 5));
						}
						const tmpCell = document.querySelector('#PRSP_Container table td');
						Expect(tmpCell.querySelectorAll('img').length).to.equal(tmpEscaped ? 0 : 1);
						Expect(tmpCell.textContent.trim()).to.equal(`Book: Title ${ tmpEscaped ? HOSTILE_TEXT : HOSTILE_TEXT.replace(/<.*>/, '') }`);
					}));

				test(
					`${ tmpScreen }: {~RecordText:…~} in a column's own template is written as ${ tmpEscaped ? 'text, with RecordSetEscapeText' : 'HTML' }`,
					() => withApp(
						{
							RecordSetEscapeText: tmpEscaped,
							DefaultRecordSetConfigurations:
							[
								buildRecordSet('Book', { RecordSetListColumns: [ { Key: 'Title', PictDashboard: { ValueTemplate: '<b class="own-template">{~RecordText:D:Record.Payload.Title~}</b>' } } ] }),
							],
						}, async (pPict) =>
					{
						pPict.providers.RecordSetRouter.navigate(`/PSRS/Book/${ tmpScreen }`);
						const tmpStop = Date.now() + 1000;
						while (!document.querySelector('.own-template'))
						{
							Expect(Date.now()).to.be.lessThan(tmpStop, `The ${ tmpScreen } did not paint.`);
							await new Promise((fResolve) => setTimeout(fResolve, 5));
						}
						const tmpCell = document.querySelector('.own-template');
						Expect(tmpCell.querySelectorAll('img').length).to.equal(tmpEscaped ? 0 : 1);
						Expect(tmpCell.textContent).to.equal(`Title ${ tmpEscaped ? HOSTILE_TEXT : HOSTILE_TEXT.replace(/<.*>/, '') }`);
					}));
			}
		}

		for (const tmpEscaped of [ false, true ])
		{
			test(
				`a filter on a linked user: the names found and chosen are written as ${ tmpEscaped ? 'text, with RecordSetEscapeText' : 'HTML' }, also by a template of the app's own`,
				() => withApp({ RecordSetEscapeText: tmpEscaped }, async (pPict) =>
				{
					await paintedCells(pPict, 'List');
					const fPainted = async (pSelector) =>
					{
						for (const tmpStop = Date.now() + 1000; !document.querySelector(pSelector);)
						{
							Expect(Date.now()).to.be.lessThan(tmpStop, `${ pSelector } did not paint.`);
							await new Promise((fResolve) => setTimeout(fResolve, 5));
						}
						return Array.from(document.querySelectorAll(pSelector));
					};
					// The page's scripts do not run here, so a click runs what the button says.
					const fClick = (pButton) => (new Function('_Pict', 'event', pButton.getAttribute('onclick')))(pPict, { preventDefault: () => {}, stopPropagation: () => {} });
					fClick(document.querySelector('#PRSP_Filter_Button_Add'));
					fClick((await fPainted('.prsp-addfilter-field-btn')).find((pButton) => pButton.outerHTML.includes(`'CreatingIDUser'`)));
					fClick((await fPainted('.prsp-addfilter-clause'))[0]);

					(await fPainted('[id$=_Search_Value]'))[0].value = 'User';
					fClick(document.querySelector('[id$=_Button_Search]'));
					const tmpImages = tmpEscaped ? 0 : 1;
					const fNames = async () => (await fPainted('[onclick*=handleAdd], [onclick*=handleRemove]')).map((pButton) => pButton.closest('tr').lastElementChild);
					const [ tmpFound ] = await fNames();
					Expect(tmpFound.textContent).to.equal(`User ${ tmpEscaped ? HOSTILE_TEXT : HOSTILE_TEXT.replace(/<.*>/, '') }`);
					Expect(tmpFound.querySelectorAll('img').length).to.equal(tmpImages);

					fClick(document.querySelector('[onclick*=handleAdd]'));
					await fPainted('[onclick*=handleRemove]');
					Expect((await fNames()).map((pName) => pName.querySelectorAll('img').length)).to.deep.equal([ tmpImages, tmpImages ]);

					// What an app would save of the filter is what it has always been.
					const tmpClause = pPict.Bundle._ActiveFilterState.Book.FilterClauses[0];
					Expect(tmpClause.ExternalRecordDisplayTemplate).to.equal('{~D:Record.Data.NameFirst~} {~D:Record.Data.NameLast~}');

					tmpClause.ExternalRecordDisplayTemplate = '<b class="own-name">{~D:Record.Data.NameLast~}</b>';
					fClick(document.querySelector('[id$=_Button_Search]'));
					Expect((await fPainted('.own-name'))[0].querySelectorAll('img').length).to.equal(tmpImages);
				}));
		}

		const PRINTED =
		{
			'without RecordSetEscapeText': { Settings: {}, Text: '[<b>"Sons" & co</b>]', List: '[<i>,2]' },
			'with RecordSetEscapeText': { Settings: { RecordSetEscapeText: true }, Text: '[&lt;b&gt;&quot;Sons&quot; &amp; co&lt;/b&gt;]', List: '[&lt;i&gt;,2]' },
		};
		for (const [ tmpWay, tmpPrinted ] of Object.entries(PRINTED))
		{
			test(
				`the tag prints the same from a template that is parsed at once, and a value that is not text as ever: ${ tmpWay }`,
				() => withApp(tmpPrinted.Settings, async (pPict) =>
				{
					const fPrint = (pValue, fCallback) => pPict.parseTemplate('[{~ProcessCell:Record.Data.Key~}]', { Payload: { Value: pValue }, Data: { Key: 'Value' } }, fCallback);
					const EXPECTED = [ [ '<b>"Sons" & co</b>', tmpPrinted.Text ], [ 0, '[0]' ], [ 12.5, '[12.5]' ], [ false, '[false]' ], [ '', '[]' ], [ null, '[null]' ], [ [ '<i>', 2 ], tmpPrinted.List ] ];
					for (const [ tmpValue, tmpExpected ] of EXPECTED)
					{
						Expect(await new Promise((fResolve, fReject) => fPrint(tmpValue, (pError, pText) => (pError ? fReject(pError) : fResolve(pText))))).to.equal(tmpExpected);
						Expect(fPrint(tmpValue)).to.equal(tmpExpected);
					}
				}));
		}
	}
);

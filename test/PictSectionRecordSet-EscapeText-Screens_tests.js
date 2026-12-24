/*
	RecordSetEscapeText on the screens where records are picked, linked and deleted, and in preview cards.

	What a record says stands there in more places than a cell: in the title of a cell, in the script of a row that is
	clicked, in the ID of that row, in the chips of a search box, in the address of a card's action. Without the option
	each of them is written as HTML. With it, each shows or gets what the record says, whatever that is. A template of
	the app's own is written as the app wrote it, either way.
*/

const libBrowserEnv = require('browser-env');

const sinon = require('sinon');
const Chai = require('chai');
const Expect = Chai.expect;

const libPict = require('pict');
const libPictSectionPicker = require('pict-section-picker');
const libPickerInput = require('pict-section-picker/source/form/Pict-Section-Picker-FormInput.js');

const libPictSectionRecordSet = require('../source/Pict-Section-RecordSet.js');
const { recordFieldText, recordScriptText, recordScriptArgument, recordElementID, recordCell } = require('../source/RecordSet-Options.js');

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

// Text that would become an element, end an attribute, or end a string in a script. In an address, %27 is a quote too.
const HOSTILE_TEXT = '<img src=x onerror=alert(1)> & "Sons" \'n\' \\co %27';
// The same, as an ID, and as a name that a record is linked by.
const HOSTILE_KEY = '\');pwned();//" x="<i>';

/** @type {Record<string, Array<Record<string, any>>>} */
const ROWS =
{
	Book:
	[
		{ IDBook: 1, GUIDBook: 'book-1', Title: `Title ${ HOSTILE_TEXT }`, ISBN: `ISBN ${ HOSTILE_TEXT }`, Pages: 12, Blurb: '<em>Loud</em>', Shelved: null, Site: 'x onmouseover=pwned() & "y"' },
		{ IDBook: 2, GUIDBook: 'book-2', Title: 'Plain', ISBN: '978-2', Pages: 0, Blurb: '', Shelved: null, Site: '' },
	],
	Author:
	[
		{ IDAuthor: 7, GUIDAuthor: 'author-7', Name: `Author ${ HOSTILE_TEXT }`, Country: `Country ${ HOSTILE_TEXT }`, Photo: `photo.png?${ HOSTILE_TEXT }`, Site: ' java\nscript:pwned()', Home: 'https://example.com/?a=1&b=2' },
	],
	Shelf: [ { IDShelf: HOSTILE_KEY, GUIDShelf: 'shelf-4', Name: HOSTILE_KEY } ],
	BookAuthorJoin: [ { IDBookAuthorJoin: 3, GUIDBookAuthorJoin: 'join-3', IDBook: 1, IDAuthor: 7 } ],
	BookShelfJoin: [ { IDBookShelfJoin: HOSTILE_KEY, GUIDBookShelfJoin: 'join-6', IDBook: 1, Name: HOSTILE_KEY } ],
};

/**
 * @param {string} pEntity
 * @param {Record<string, any>} [pOverrides]
 * @return {Record<string, any>}
 */
function buildRecordSet(pEntity, pOverrides)
{
	const tmpColumns = Object.keys(ROWS[pEntity][0]);
	return Object.assign(
		{
			RecordSet: pEntity,
			RecordSetType: 'MeadowEndpoint',
			RecordSetMeadowEntity: pEntity,
			RecordSetURLPrefix: '/1.0/',
			// A bundled schema (as an app manifest hands it over), so no provider fetches /Schema.
			RecordSetSchema:
			{
				title: pEntity, type: 'object', required: [],
				properties: Object.fromEntries(tmpColumns.map((pColumn) => [ pColumn, { type: 'string' } ])),
				MeadowSchema:
				{
					Scope: pEntity, DefaultIdentifier: `ID${ pEntity }`,
					Schema: tmpColumns.map((pColumn) => ({ Column: pColumn, Type: (pColumn === `ID${ pEntity }`) ? 'AutoIdentity' : ((pColumn === `GUID${ pEntity }`) ? 'AutoGUID' : 'String') })),
				},
			},
		}, pOverrides || {});
}

/**
 * Stand in for the REST API: a list answers the rows its FBV~…~EQ and FBL~…~INN filters ask for, and a record itself.
 * @param {any} pPict
 */
function installFakeAPI(pPict)
{
	sinon.stub(Object.getPrototypeOf(pPict.EntityProvider.restClient), 'getJSON').callsFake((pRequest, fCallback) =>
	{
		const tmpURL = (typeof pRequest === 'string') ? pRequest : pRequest.url;
		const [ , tmpEntity, tmpPlural, tmpRest ] = /\/1\.0\/([A-Z][A-Za-z]+?)(s?)(\/.*|$)/.exec(tmpURL);
		let tmpRows = JSON.parse(JSON.stringify(ROWS[tmpEntity]));
		setTimeout(() =>
		{
			if (!tmpPlural)
			{
				return fCallback(null, { statusCode: 200 }, tmpRows.find((pRow) => String(pRow[`ID${ tmpEntity }`]) === tmpRest.slice(1)));
			}
			for (const [ , tmpColumn, tmpValues ] of tmpRest.matchAll(/FB[VL]~([A-Za-z]+)~(?:EQ|INN)~([^~/]+)/g))
			{
				const tmpWanted = tmpValues.split(',').map(decodeURIComponent);
				tmpRows = tmpRows.filter((pRow) => !(tmpColumn in pRow) || tmpWanted.includes(String(pRow[tmpColumn])));
			}
			return fCallback(null, { statusCode: 200 }, tmpRest.startsWith('/Count') ? { Count: tmpRows.length } : tmpRows);
		}, 0);
	});
}

const TABLE_COLUMNS =
[
	'Title', 'Pages', 'Shelved',
	{ Key: 'Blurb', Template: '<div class="own-template">{~D:Record.Blurb~}</div>' },
	// An address is where a template mostly has a quote, and this one follows the option as the README says.
	{ Key: 'Site', Template: '<a href="{~RecordText:D:Record.Site~}">{~RecordText:D:Record.Site~}</a>' },
];

/**
 * What an app has still to draw when its test is over must not go into the page of the next one.
 * @param {any} pPict
 */
function switchOff(pPict)
{
	const fNothing = () => {};
	Object.assign(pPict.ContentAssignment, { customGetElementFunction: () => [], customReadFunction: () => '', customAssignFunction: fNothing, customAppendFunction: fNothing, customPrependFunction: fNothing, customInsertBeforeFunction: fNothing, customInsertAfterFunction: fNothing });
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
			Product: 'EscapeTextScreensTest',
			DefaultRecordSetConfigurations:
			[
				buildRecordSet('Book',
					{
						RecordSetAllowBulkDelete: true, RecordSetAdvancedDelete: true, RecordSetListColumns: [ { Key: 'Title' }, { Key: 'Pages' }, { Key: 'Shelved' } ],
						ReadLayout: 'Tab', RecordSetReadTabs: [ { Type: 'Association', Association: 'BookAuthor', Title: 'Authors' } ],
						RecordSetBulkAssociations: [ { Association: 'BookAuthor', Title: 'Authors' }, { Association: 'BookShelf', Title: 'Shelves' } ],
					}),
				buildRecordSet('Author'),
				buildRecordSet('Shelf', { RecordSetAllowBulkDelete: true }),
			],
			Associations:
			{
				BookAuthor:
				{
					JoinEntity: 'BookAuthorJoin',
					SideA: { RecordSet: 'Book', DisplayField: 'Title', ChipFields: [ 'ISBN' ], TableColumns: TABLE_COLUMNS },
					SideB: { RecordSet: 'Author', ChipFields: [ 'Country', { Field: 'IDAuthor', Label: 'No. & ID' }, { Template: '{~D:Record.Country~}!' } ] },
				},
				// A side whose records are linked by their name.
				BookShelf: { JoinEntity: 'BookShelfJoin', SideA: { RecordSet: 'Book', DisplayField: 'Title', TableColumns: TABLE_COLUMNS }, SideB: { RecordSet: 'Shelf', IDField: 'Name' } },
			},
		}, pSettings));
	_Pict.LogNoisiness = 0;
	installFakeAPI(_Pict);
	_Pict.addProvider('Pict-Section-Picker', libPictSectionPicker.default_configuration, libPictSectionPicker);
	const _Application = new DoNothingApplication(_Pict, {});
	_Pict.PictApplication = _Application;
	return new Promise((fResolve, fReject) =>
	{
		_Application.testDone = () => Promise.resolve().then(() => fReady(_Pict)).finally(() => switchOff(_Pict)).then(fResolve, fReject);
		_Application.initialize();
	});
}

/**
 * @param {string} pSelector
 * @return {Promise<Array<any>>} The elements, once there are any.
 */
async function painted(pSelector)
{
	for (const tmpStop = Date.now() + 1000; !document.querySelector(pSelector);)
	{
		Expect(Date.now()).to.be.lessThan(tmpStop, `${ pSelector } did not paint.`);
		await new Promise((fResolve) => setTimeout(fResolve, 5));
	}
	return Array.from(document.querySelectorAll(pSelector));
}

/**
 * The page's scripts do not run here, so a click runs what the element says. `pwned` is what a script from a record would call.
 * @param {any} pPict
 * @param {any} pElement
 */
function click(pPict, pElement)
{
	const fPwned = () => { throw new Error('A script from a record ran.'); };
	(new Function('_Pict', 'event', 'pwned', pElement.getAttribute('onclick'))).call(pElement, pPict, { preventDefault: () => {}, stopPropagation: () => {} }, fPwned);
}

// Where each screen is, and how its rows are found.
const SCREENS =
{
	'bulk delete': { Route: '/PSRS/Book/BulkDelete', Row: '.prsp-btbl-row', Selected: (pPict) => pPict.views['RSP-RecordSet-BulkDelete']._selected },
	'associate': { Route: '/PSRS/Author/Associate/BookAuthor/7', Row: '.prsp-rtbl-row', Selected: (pPict) => pPict.views['RSP-RecordSet-Associate']._selected },
	'matrix': { Route: '/PSRS/AssociateMatrix/BookAuthor', Row: '.prsp-mtbl-row[id*="_Left_row_"]', Selected: (pPict) => pPict.views['RSP-RecordSet-AssociateMatrix']._side.Left.selected },
	'unlink': { Route: '/PSRS/AssociateUnlink/BookAuthor/Author/7', Row: '.prsp-utbl-row', Selected: (pPict) => pPict.views['RSP-RecordSet-AssociateUnlink']._selected },
};

suite
(
	'PictSectionRecordSet EscapeText Screens',
	() =>
	{
		setup(() =>
		{
			libBrowserEnv({ url: 'http://localhost/' });
			document.body.innerHTML = '<div id="PRSP_Container"></div>';
			window.localStorage.clear();
		});

		teardown(() =>
		{
			sinon.restore();
		});

		for (const tmpEscaped of [ false, true ])
		{
			const tmpSettings = { RecordSetEscapeText: tmpEscaped };
			const tmpWay = tmpEscaped ? 'text, with RecordSetEscapeText' : 'HTML';
			const tmpShown = (pText) => (tmpEscaped ? pText : pText.replace(/<.*>/, ''));

			for (const [ tmpScreen, tmpPage ] of Object.entries(SCREENS))
			{
				test(
					`${ tmpScreen } screen: a cell is written as ${ tmpWay }, and a row can be chosen`,
					() => withApp(tmpSettings, async (pPict) =>
					{
						pPict.providers.RecordSetRouter.navigate(tmpPage.Route);
						const [ tmpRow ] = await painted(tmpPage.Row);
						const tmpCells = Array.from(tmpRow.querySelectorAll('td')).slice(1);

						Expect(tmpCells[0].querySelectorAll('img').length).to.equal(tmpEscaped ? 0 : 1);
						if (tmpEscaped)
						{
							Expect(tmpCells[0].textContent).to.equal(`Title ${ HOSTILE_TEXT }`);
							Expect(tmpCells[0].getAttribute('title')).to.equal(`Title ${ HOSTILE_TEXT }`);
							Expect(tmpCells[0].attributes.length).to.equal(1, 'A record may not add attributes to a cell.');
						}
						Expect(tmpCells[1].textContent).to.equal('12');
						Expect(tmpCells[2].textContent).to.equal('', 'A value that is missing shows nothing.');
						if (tmpScreen !== 'bulk delete')
						{
							Expect(tmpCells[3].querySelector('.own-template em').textContent).to.equal('Loud', 'The template of a column is the app\'s.');
							// The markup of a template would end the title of its cell. Without the option it still does.
							Expect(tmpCells[3].textContent).to.equal(tmpEscaped ? 'Loud' : 'Loud">Loud');
							Expect(tmpCells[3].getAttribute('title')).to.equal(tmpEscaped ? 'Loud' : '<div class=');
							Expect(tmpCells[4].hasAttribute('onmouseover')).to.equal(!tmpEscaped);
							if (tmpEscaped)
							{
								Expect(tmpCells[4].getAttribute('title')).to.equal(ROWS.Book[0].Site);
								Expect(tmpCells[4].innerHTML).to.equal('<a href="x onmouseover=pwned() &amp; &quot;y&quot;">x onmouseover=pwned() &amp; "y"</a>');
							}
						}

						const tmpWasSelected = tmpRow.classList.contains('is-selected');
						click(pPict, tmpRow);
						Expect(tmpRow.classList.contains('is-selected')).to.equal(!tmpWasSelected);

						if (tmpScreen === 'unlink')
						{
							// This one searches the text of the rows that it has: here what a template of the app's writes.
							const tmpView = pPict.views['RSP-RecordSet-AssociateUnlink'];
							Expect([ '& "y"', '& "z"' ].map((pTerm) => { tmpView._search = pTerm; return tmpView._filteredItems().length; })).to.deep.equal([ 1, 0 ]);
						}
					}));
			}

			test(
				`bulk delete: the names of the records to replace are written as ${ tmpWay }`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					pPict.providers.RecordSetRouter.navigate('/PSRS/Book/BulkDelete');
					click(pPict, (await painted('.prsp-btbl-row'))[0]);
					pPict.views['RSP-RecordSet-BulkDelete'].setMode('Advanced');
					const [ tmpRow ] = await painted('.prsp-bdel-reassign-row');
					Expect(tmpRow.querySelectorAll('img').length).to.equal(tmpEscaped ? 0 : 1);
					if (tmpEscaped)
					{
						Expect(tmpRow.querySelector('.prsp-bdel-reassign-name').textContent).to.equal(`Title ${ HOSTILE_TEXT }`);
						Expect(tmpRow.querySelector('.prsp-bdel-reassign-name').getAttribute('title')).to.equal(`Title ${ HOSTILE_TEXT }`);
					}
				}));

			test(
				`the search box of an association: its chips are written as ${ tmpWay }, before and after one is chosen`,
				() => withApp(Object.assign({ FieldDecoration: { Global: true } }, tmpSettings), async (pPict) =>
				{
					const tmpChosen = [];
					const tmpConfig = pPict.providers.RecordSetAssociationManager.buildOtherPickerConfig('BookAuthor', 'Book', false, { DestinationAddress: '#PRSP_Container', OnChange: (pValue, pOption) => tmpChosen.push([ pValue, pOption ]) });
					const tmpPicker = pPict.providers['Pict-Section-Picker'].createEntityPicker('ChipPicker', tmpConfig);
					tmpPicker.render();
					tmpPicker.open();
					// A column that a person pins with the button next to the search box.
					await painted('.pps-option');
					tmpPicker.toggleDecorateField('Photo');

					const tmpCountry = tmpShown(`Country ${ HOSTILE_TEXT }`);
					const tmpOwnChips = [ tmpCountry, 'No. & ID: 7', `${ tmpCountry }!` ];
					const fChips = () => Array.from(document.querySelectorAll('.pps-tag'));
					Expect(fChips().map((pChip) => pChip.textContent)).to.deep.equal(tmpOwnChips.concat([ `Photo: ${ tmpShown(`photo.png?${ HOSTILE_TEXT }`) }` ]));
					Expect(document.querySelectorAll('.pps-tag img').length).to.equal(tmpEscaped ? 0 : 3);
					Expect(document.querySelector('.pps-option-label').textContent.trim()).to.equal(`Author ${ HOSTILE_TEXT }`, 'The picker escapes the name itself.');

					click(pPict, document.querySelector('.pps-option'));
					Expect(fChips().map((pChip) => pChip.textContent)).to.deep.equal(tmpOwnChips);
					Expect(document.querySelectorAll('.pps-tag img').length).to.equal(tmpEscaped ? 0 : 2);
					// A handler gets the record as it is.
					Expect(tmpChosen.length).to.equal(1);
					Expect(tmpChosen[0][0]).to.equal(7);
					Expect(tmpChosen[0][1].Record).to.deep.equal(ROWS.Author[0]);
				}));

			test(
				`the search boxes of a quick filter and of the bulk delete: a column that a user pins is written as ${ tmpWay }`,
				() => withApp(Object.assign({ FieldDecoration: { Global: true } }, tmpSettings), async (pPict) =>
				{
					if (!tmpEscaped)
					{
						// An app can have a controller of its own in the place of the module's, from before there was this method.
						pPict.PictSectionRecordSet.applyRecordText = undefined;
					}
					const fPinned = async (pPickerHash, pFields) =>
					{
						pPict.views[pPickerHash].open();
						await painted('.pps-option:not(.pps-clear-option)');
						pFields.forEach((pField) => pPict.views[pPickerHash].toggleDecorateField(pField));
						Expect(document.querySelectorAll('.pps-tag img').length).to.equal(tmpEscaped ? 0 : 1, pPickerHash);
						const tmpTags = Array.from(document.querySelectorAll('.pps-tag')).map((pTag) => pTag.textContent);
						pPict.views[pPickerHash].close();
						return tmpTags;
					};
					const tmpProvider = pPict.providers['RSP-Provider-Book'];
					await tmpProvider.getRecordSchema();
					tmpProvider._FilterSchema.Title.AvailableClauses.push({ ClauseKey: 'Authors', FilterKey: 'Title', Type: 'InternalJoinSelectedValueList', Label: 'Author', RemoteTable: 'Author', JoinExternalConnectionColumn: 'IDAuthor' });
					tmpProvider.options.QuickFilters = [ { Field: 'Title', ClauseKey: 'Authors' } ];
					pPict.providers.RecordSetRouter.navigate('/PSRS/Book/List');
					await painted('.prsp-quickfilter .pps-control');
					Expect(await fPinned('Quick-Picker-Book-Title', [ 'Country' ])).to.deep.equal([ `Country: ${ tmpShown(`Country ${ HOSTILE_TEXT }`) }` ]);

					pPict.providers.RecordSetRouter.navigate('/PSRS/Book/BulkDelete');
					click(pPict, (await painted('.prsp-btbl-row'))[1]);
					pPict.views['RSP-RecordSet-BulkDelete'].setMode('Advanced');
					await painted('.prsp-bdel-reassign-row .pps-control');
					// A value that is missing gives no chip.
					Expect(await fPinned(Object.keys(pPict.views).find((pHash) => pHash.includes('_ReplPicker_')), [ 'ISBN', 'Shelved' ])).to.deep.equal([ `ISBN: ${ tmpShown(`ISBN ${ HOSTILE_TEXT }`) }`, 'ISBN: 978-2' ]);
				}));

			// How the app says what the name of a record is.
			for (const [ tmpType, tmpNamedBy, tmpLast ] of [ [ 'InternalJoinSelectedValueList', 'TextField', false ], [ 'InternalJoinSelectedValueList', 'TextTemplate', true ], [ 'InternalJoinSelectedValueList', 'EntityListEntryTemplate', false ], [ 'NumericMatch', 'TextTemplate', false ] ])
			{
				test(
					`a ${ tmpType } filter with the picker and a ${ tmpNamedBy }: the column in its EntityTag, ${ tmpLast ? 'after' : 'before' } the name, is ${ tmpEscaped ? 'a part of the name, with RecordSetEscapeText' : 'a tag, written as HTML' }`,
					() => withApp(tmpSettings, async (pPict) =>
					{
						libPickerInput.registerPickerInputType(pPict);
						pPict.views['PRSP-FilterType-InternalJoinSelectedValueList'].options.EntityInputType = 'Picker';
						pPict.providers.RecordSetRouter.navigate('/PSRS/Book/List');
						await painted('#PRSP_Container tbody tr');
						const tmpForm = Object.assign({ EntityTag: 'Country', EntityTagLast: tmpLast },
							(tmpNamedBy === 'TextTemplate') ? { TextTemplate: '{~RecordText:D:Record.Name~} ({~D:Record.IDAuthor~})' } : { TextField: 'GUIDAuthor' },
							(tmpType === 'NumericMatch') ? { InputType: 'Picker', Entity: 'Author', ValueField: 'IDAuthor', SearchFields: [ 'Name' ] } : {});
						const tmpFormAsSet = JSON.parse(JSON.stringify(tmpForm));
						pPict.providers['RSP-Provider-Book']._FilterSchema.Title.AvailableClauses.push(
							{
								ClauseKey: 'Authors', FilterKey: 'Title', Type: tmpType, Label: 'Author', RemoteTable: 'Author', FilterByColumn: 'IDAuthor', ExternalFilterByColumns: [ 'Name' ], CoreConnectionColumn: 'IDAuthor',
								JoinInternalConnectionColumn: 'IDAuthor', JoinExternalConnectionColumn: 'IDAuthor', URLPrefix: '/1.0/', PictForm: tmpForm,
								EntityListEntryTemplate: (tmpNamedBy === 'EntityListEntryTemplate') ? '{~D:Record.Name~}!' : undefined,
							});
						pPict.views['PRSP-Filters'].addFilter(null, 'Book', 'List', 'Title', 'Authors');
						await painted('.pps-control, .pps-valuebox, .pps-root');
						pPict.views[Object.keys(pPict.views).find((pHash) => pHash.startsWith('Picker-'))].open();
						await painted('.pps-option-label');

						const tmpName = { TextField: ROWS.Author[0].GUIDAuthor, TextTemplate: `Author ${ HOSTILE_TEXT } (7)`, EntityListEntryTemplate: `Author ${ HOSTILE_TEXT }!` }[tmpNamedBy];
						const tmpParts = [ tmpShown(`Country ${ HOSTILE_TEXT }`), tmpName ];
						const tmpText = (tmpLast ? tmpParts.reverse() : tmpParts).join(' ');
						const OPTION = '.pps-option:not(.pps-clear-option)';
						// A choice, and the one that was made: a chip when there can be more than one.
						for (const tmpPlace of [ OPTION, (tmpType === 'NumericMatch') ? '[id^="PPS_Value_"]' : '.pps-chip' ])
						{
							const [ tmpEntry ] = await painted(tmpPlace);
							Expect(tmpEntry.querySelectorAll('.pps-tag').length).to.equal(tmpEscaped ? 0 : 1, tmpPlace);
							Expect(tmpEntry.querySelectorAll('img').length).to.equal(tmpEscaped ? 0 : 1, tmpPlace);
							if (tmpEscaped)
							{
								Expect((tmpEntry.querySelector('.pps-option-label, .pps-chip-text') || tmpEntry).textContent.trim()).to.equal(tmpText, tmpPlace);
							}
							if (tmpPlace === OPTION)
							{
								click(pPict, tmpEntry);
							}
						}
						Expect(tmpForm).to.deep.equal(tmpFormAsSet, 'The app\'s own settings stay as they are.');
						Expect(pPict.Bundle._ActiveFilterState.Book.FilterClauses[0].PictForm.EntityTag).to.equal('Country', 'And so does the filter, which can be saved.');
					}));
			}

			test(
				`a preview card: a field is written as ${ tmpWay }, and a template of the app's own as it is`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					const tmpManager = pPict.providers.RecordSetCardManager;
					tmpManager.registerCard('Author',
						{
							Title: 'Name', Subtitle: '<i class="own-template">{~D:Record.Country~}</i>', Image: 'Photo',
							Fields: [ { Label: 'Country', Value: 'Country' }, { Label: 'Own', Value: '<b class="own-template">{~RecordText:D:Record.Country~}</b>' }, { Label: 'None', Value: 'Nothing' } ],
						});
					tmpManager.openCard('Author', ROWS.Author[0], document.body);
					const tmpCard = document.querySelector('.psrs-card');

					Expect(tmpCard.querySelectorAll('.psrs-card-title img').length).to.equal(tmpEscaped ? 0 : 1);
					Expect(tmpCard.querySelectorAll('.psrs-card-subtitle img').length).to.equal(1);
					const tmpValues = Array.from(tmpCard.querySelectorAll('.psrs-card-value'));
					Expect(tmpValues.length).to.equal(2, 'A field that is empty leaves the card.');
					Expect(tmpValues.map((pValue) => pValue.querySelectorAll('img').length)).to.deep.equal(tmpEscaped ? [ 0, 0 ] : [ 1, 1 ]);
					Expect(tmpValues[1].querySelectorAll('b.own-template').length).to.equal(1);
					if (tmpEscaped)
					{
						Expect(tmpCard.querySelector('.psrs-card-title').textContent).to.equal(`Author ${ HOSTILE_TEXT }`);
						Expect(tmpValues.map((pValue) => pValue.textContent)).to.deep.equal([ `Country ${ HOSTILE_TEXT }`, `Country ${ HOSTILE_TEXT }` ]);
						Expect(tmpCard.querySelector('.psrs-card-img img').getAttribute('src')).to.equal(`photo.png?${ HOSTILE_TEXT }`);
						Expect(tmpCard.querySelector('.psrs-card-img').children.length).to.equal(1);
					}
				}));

			for (const tmpRich of [ false, true ])
			{
				test(
					`a ${ tmpRich ? 'rich' : 'preview' } card: an address that a record gives ${ tmpEscaped ? 'is not followed when it is a script, with RecordSetEscapeText' : 'may be a script' }`,
					() => withApp(tmpSettings, async (pPict) =>
					{
						const tmpManager = pPict.providers.RecordSetCardManager;
						tmpManager.registerCard('Author',
							{
								Title: 'Name',
								Actions:
								[
									{ Label: 'Home', URL: 'Home' }, { Label: 'Site', URL: 'Site' }, { Label: 'Button', Handler: 'void(0)' }, { Label: 'Nothing' }, { Label: 'Template', URL: '{~D:Record.Site~}' },
									{ Label: 'Own script', Route: 'javascript:void({~D:Record.IDAuthor~})' }, { Label: 'View', Route: '#/PSRS/Author/View/{~D:Record.GUIDAuthor~}' },
									// Without the option, a quote in the name ends the address on a preview card.
									...((tmpEscaped || tmpRich) ? [ { Label: 'Search', URL: '/find?name={~D:Record.Name~}&again={~RecordText:D:Record.Name~}' }, { Label: 'Find', Route: '#/find/{~D:Record.Name~}' } ] : []),
								],
							});
						tmpManager.openCard('Author', ROWS.Author[0], document.body, { Rich: tmpRich });
						await painted('.psrs-card-actions');
						const tmpAddresses = Object.fromEntries(Array.from(document.querySelectorAll('.psrs-card-actions a')).map((pLink) => [ pLink.textContent, pLink.getAttribute('href') ]));
						const tmpSite = tmpEscaped ? null : ROWS.Author[0].Site;
						Expect(tmpAddresses).to.deep.equal(Object.assign(
							{
								'Home': 'https://example.com/?a=1&b=2', 'Site': tmpSite, 'Template': tmpSite,
								'Own script': 'javascript:void(7)', 'View': '#/PSRS/Author/View/author-7',
							}, (tmpEscaped || tmpRich) ? { 'Search': `/find?name=${ ROWS.Author[0].Name }&again=${ ROWS.Author[0].Name }`, 'Find': `#/find/${ ROWS.Author[0].Name }` } : {}));
						Expect(document.querySelectorAll('.psrs-card-actions img').length).to.equal(0);
					}));
			}

			test(
				`preview cards on their own, without the rest of the module: a field is written as ${ tmpWay }`,
				() =>
				{
					const _Pict = new libPict(Object.assign({ Product: 'CardsOnly' }, tmpSettings));
					_Pict.LogNoisiness = 0;
					const tmpManager = _Pict.addProvider('RecordSetCardManager', libPictSectionRecordSet.CardManager.default_configuration, libPictSectionRecordSet.CardManager);
					tmpManager.registerCard('Author', { Title: 'Name', Subtitle: 'Photo', Fields: [ { Label: 'Country', Value: 'Country' } ] });
					tmpManager.openCard('Author', ROWS.Author[0], document.body);
					const tmpCard = document.querySelector('.psrs-card');
					Expect(tmpCard.querySelectorAll('img').length).to.equal(tmpEscaped ? 0 : 3);
					Expect(tmpCard.textContent).to.equal(`${ tmpShown(`Author ${ HOSTILE_TEXT }`) }${ tmpShown(`photo.png?${ HOSTILE_TEXT }`) }Country${ tmpShown(`Country ${ HOSTILE_TEXT }`) }`);
				});
		}

		// The associate and matrix screens find a shelf by its name here. The unlink screen has the ID of the link, and the bulk delete that of the shelf.
		for (const [ tmpScreen, tmpRoute, tmpRowSelector, fFindSelected ] of
			[
				[ 'associate', '/PSRS/Book/Associate/BookShelf/1', '.prsp-rtbl-row', SCREENS['associate'].Selected ],
				[ 'matrix', '/PSRS/AssociateMatrix/BookShelf', '.prsp-mtbl-row', (pPict) => pPict.views['RSP-RecordSet-AssociateMatrix']._side.Right.selected ],
				[ 'unlink', '/PSRS/AssociateUnlink/BookShelf/Book/1', '.prsp-utbl-row', SCREENS['unlink'].Selected ],
				[ 'bulk delete', '/PSRS/Shelf/BulkDelete', '.prsp-btbl-row', SCREENS['bulk delete'].Selected ],
			])
		{
			test(
				`${ tmpScreen } screen: with RecordSetEscapeText, a record whose ID is text can be chosen, whatever that is`,
				() => withApp({ RecordSetEscapeText: true }, async (pPict) =>
				{
					pPict.providers.RecordSetRouter.navigate(tmpRoute);
					await painted(tmpRowSelector);
					const tmpFindRow = () => Array.from(document.querySelectorAll(tmpRowSelector)).find((pRow) => pRow.textContent.includes(HOSTILE_KEY));
					for (const tmpStop = Date.now() + 1000; !tmpFindRow() && (Date.now() < tmpStop);)
					{
						await new Promise((fResolve) => setTimeout(fResolve, 5));
					}
					const tmpRow = tmpFindRow();
					Expect(Array.from(tmpRow.attributes).map((pAttribute) => pAttribute.name)).to.deep.equal([ 'id', 'class', 'onclick' ]);
					const fSelected = () => Object.keys(fFindSelected(pPict));
					const tmpWasSelected = tmpRow.classList.contains('is-selected');
					Expect(fSelected()).to.deep.equal(tmpWasSelected ? [ HOSTILE_KEY ] : []);
					click(pPict, tmpRow);
					Expect(fSelected()).to.deep.equal(tmpWasSelected ? [] : [ HOSTILE_KEY ]);
					Expect(tmpRow.classList.contains('is-selected')).to.equal(!tmpWasSelected);
				}));
		}

		test(
			'the association tab: with RecordSetEscapeText, the IDs of a link are text on the page and arguments in its scripts',
			() => withApp({ RecordSetEscapeText: true }, async (pPict) =>
			{
				const tmpManager = pPict.providers.RecordSetAssociationManager;
				pPict.providers.RecordSetCardManager.registerCard('Shelf', { Title: 'Name' });
				tmpManager.addAssociation('BookShelfTab', { JoinEntity: 'BookShelfJoin', JoinEditableFields: [ { Field: 'GUIDBookShelfJoin' } ], SideA: { RecordSet: 'Book', DisplayField: 'Title' }, SideB: { RecordSet: 'Shelf', IDField: 'Name' } });
				document.body.innerHTML = '<div id="PRSP_AssociationEditor_Container"></div>';
				const libEditor = libPictSectionRecordSet.AssociationEditorView;
				const tmpView = pPict.addView('Editor', Object.assign({}, libEditor.default_configuration, { AssociationHash: 'BookShelfTab', ThisRecordSet: 'Book', ThisID: 1 }), libEditor);
				await tmpView.renderEditor();
				Expect(document.querySelector('.prsp-assoc-row-id').textContent).to.equal(`#${ HOSTILE_KEY }`);
				const tmpOpened = [];
				pPict.providers.RecordSetCardManager.openCard = (...pArguments) => tmpOpened.push(pArguments.slice(0, 2));
				(new Function('_Pict', 'event', document.querySelector('.prsp-assoc-row-name .psrs-card-trigger').getAttribute('onclick')))(pPict, { stopPropagation: () => {} });
				Expect(tmpOpened).to.deep.equal([ [ 'Shelf', HOSTILE_KEY ] ], 'The preview card is looked up by the ID as it is.');
				/** @type {Array<any>} */
				const tmpCalled = [];
				tmpView.removeItem = (...pArguments) => tmpCalled.push(pArguments);
				tmpView.updateField = (...pArguments) => tmpCalled.push(pArguments);
				click(pPict, document.querySelector('.prsp-assoc-remove'));
				const tmpInput = document.querySelector('.prsp-assoc-cfg input');
				(new Function('_Pict', 'pwned', tmpInput.getAttribute('onchange'))).call(tmpInput, pPict, () => { throw new Error('A script from a record ran.'); });
				Expect(tmpCalled).to.deep.equal([ [ HOSTILE_KEY ], [ HOSTILE_KEY, 'GUIDBookShelfJoin', 'join-6' ] ]);
			}));

		test(
			'an option of a search box says the same with RecordSetEscapeText, whatever the app asks of the picker',
			() => withApp({ RecordSetEscapeText: true }, async (pPict) =>
			{
				const tmpPicker = pPict.providers['Pict-Section-Picker'];
				const tmpAsked =
				[
					{ TextField: 'Title' },
					{ TextField: 'Missing' },
					{ TextTemplate: '{~D:Record.Title~} ({~D:Record.Pages~})' },
					{ TextField: 'Title', EntityTag: 'Pages' },
					{ TextField: 'Title', JoinEntity: 'Author' },
					{ TextField: 'Title', JoinEntity: 'Author', JoinEntityFirst: false, JoinSeparator: ' / ', EntityTags: [ 'Pages', { Field: 'Pages', Label: 'Pages' }, 'Missing' ] },
					{ TextField: 'Missing', JoinEntity: 'Author', ValueField: 'GUIDBook' },
				];
				const tmpRecords = [ { IDBook: 2, GUIDBook: 'book-2', Title: 'Plain', Pages: 0 }, { IDBook: 3, GUIDBook: 'book-3', Title: 'Joined', Pages: 9, IDAuthor: 8 }, { IDBook: 4, GUIDBook: 'book-4', Title: 'Half', Pages: null, IDAuthor: 9 } ];
				const tmpAuthors = [ { IDAuthor: 8, Name: 'Someone' }, { IDAuthor: 9, Name: '' } ];
				sinon.stub(pPict.EntityProvider, 'getEntitySetPage').callsFake((pEntity, pFilter, pCursor, pSize, fCallback) => fCallback(null, JSON.parse(JSON.stringify((pEntity === 'Author') ? tmpAuthors : tmpRecords))));
				sinon.stub(pPict.EntityProvider, 'getEntitySet').callsFake((pEntity, pFilter, fCallback) => fCallback(null, JSON.parse(JSON.stringify(tmpAuthors))));
				// A number in a chip shows the same as its text does.
				const fPlain = (pFound) => JSON.parse(JSON.stringify(pFound), (pKey, pValue) => ((/^Tags?$/.test(pKey) && (pValue !== null)) ? [].concat(pValue).map(String) : pValue));
				for (const tmpConfig of tmpAsked.map((pAsked) => Object.assign({ Entity: 'Book' }, pAsked)))
				{
					const tmpPickersOwn = await tmpPicker.createEntityDataProvider(tmpConfig)('', 0);
					const tmpOurs = await tmpPicker.createEntityDataProvider(pPict.PictSectionRecordSet.applyRecordText(Object.assign({}, tmpConfig)))('', 0);
					Expect(tmpPickersOwn.results.length).to.equal(3);
					Expect(JSON.stringify(tmpPickersOwn).includes('Someone')).to.equal(Boolean(tmpConfig.JoinEntity), 'The name of the joined record is there.');
					Expect(fPlain(tmpOurs)).to.deep.equal(fPlain(tmpPickersOwn), JSON.stringify(tmpConfig));
				}
				const tmpTagged = pPict.PictSectionRecordSet.applyRecordText({ Entity: 'Book', EntityTag: 'Title' });
				Expect(tmpTagged.MapRecord({ Title: '<i>' }).Tag).to.equal('&lt;i&gt;');
				Expect(tmpTagged.MapRecord({ Title: null }).Tag).to.equal(null);
				const fOwnMapping = (pRecord) => ({ Value: pRecord.IDBook, Text: 'Own' });
				Expect(pPict.PictSectionRecordSet.applyRecordText({ MapRecord: fOwnMapping }).MapRecord).to.equal(fOwnMapping);
			}));

		test(
			'the script of an action on a preview card gets the exact value, with RecordSetEscapeText',
			() => withApp({ RecordSetEscapeText: true }, async (pPict) =>
			{
				const tmpManager = pPict.providers.RecordSetCardManager;
				tmpManager.registerCard('Author',
					{
						Title: 'Name',
						Actions: [ { Label: 'Own', Handler: 'take(\'{~D:Record.Name~}\', {~D:Record.IDAuthor~}, \'{~RecordText:D:Record.Country~}\', \'{~D:Record.Nothing~}\')' } ],
					});
				tmpManager.openCard('Author', ROWS.Author[0], document.body);
				const tmpButton = document.querySelector('.psrs-card-actions button');
				Expect(Array.from(tmpButton.attributes).map((pAttribute) => pAttribute.name)).to.deep.equal([ 'type', 'class', 'onclick' ]);
				/** @type {Array<any>} */
				let tmpTaken = [];
				(new Function('_Pict', 'take', tmpButton.getAttribute('onclick')))(pPict, (...pArguments) => { tmpTaken = pArguments; });
				Expect(tmpTaken).to.deep.equal([ ROWS.Author[0].Name, 7, ROWS.Author[0].Country, '' ]);
			}));

		for (const tmpEscaped of [ false, true ])
		{
			test(
				`a template that a card or a filter names by its address ${ tmpEscaped ? 'counts as if it were written there, with RecordSetEscapeText' : 'is used as it is' }`,
				() => withApp({ RecordSetEscapeText: tmpEscaped }, async (pPict) =>
				{
					const tmpAuthor = Object.assign({}, ROWS.Author[0], { Name: 'x\'); pwned(\'&amp; <b>' });
					Object.assign(pPict.AppData,
						{
							Left: '{~D:Record.Name~}', Changed: '{~RecordText:D:Record.Name~}', Outer: '{[ AppData.Left ]}', Script: 'take(\'{~D:Record.Name~}\', {~D:Record.IDAuthor~})', Markup: '<i>{~D:Record.Name~}</i>',
							Site: 'https://one.invalid/{~D:Record.Name~}', Named: { 'Own:Name': '{~D:Record.Name~}', Number: 5 },
						});
					const tmpManager = pPict.providers.RecordSetCardManager;
					const fActions = (pAction, pRecord, pOptions) =>
					{
						tmpManager.closeCard();
						tmpManager.registerCard('Author', { Title: 'Name', Actions: [ pAction ] });
						tmpManager.openCard('Author', pRecord || tmpAuthor, document.body, pOptions);
						return document.querySelector('.psrs-card-actions a, .psrs-card-actions button');
					};
					const fRun = (pHandler) =>
					{
						/** @type {Array<any>} */
						const tmpDone = [];
						const tmpScript = fActions({ Label: 'Own', Handler: pHandler }).getAttribute('onclick');
						(new Function('_Pict', 'take', 'pwned', tmpScript))(pPict, (...pArguments) => tmpDone.push(pArguments), () => tmpDone.push('PWNED'));
						return tmpDone;
					};
					for (const tmpName of [ 'Left', 'Outer' ])
					{
						if (tmpEscaped)
						{
							Expect(fRun(`take('{[AppData.${ tmpName }]}')`)).to.deep.equal([ [ tmpAuthor.Name ] ], tmpName);
						}
						else
						{
							Expect(fRun(`take('{[AppData.${ tmpName }]}')`)[1]).to.equal('PWNED', tmpName);
						}
					}
					if (tmpEscaped)
					{
						Expect(fRun('take(\'{[AppData.Changed]}\')')).to.deep.equal([ [ tmpAuthor.Name ] ], 'RecordText: in the template does no harm.');
						Expect(fRun('{[AppData.Script]}')).to.deep.equal([ [ tmpAuthor.Name, 7 ] ], 'The script itself stays the app\'s.');
						Expect(fRun('take(\'{[AppData.Named["Own:Name"]]}\')')).to.deep.equal([ [ tmpAuthor.Name ] ], 'A key can have a colon in it.');
						Expect(fRun('take(\'{~D:Record.Nothing:{[AppData.Left]}~}\')')).to.deep.equal([ [ '{[AppData.Left]}' ] ], 'Inside of a tag it is text.');
						Expect(fRun('take({~D:Record.IDAuthor~}, {[\'a\']: 5}.a)')).to.deep.equal([ [ 7, 5 ] ], 'A script can have a {[ of its own.');
						Expect(fRun('take({~RecordScriptArgument:D:Record.Name~}, \'{~RecordScriptText:D:Record.Name~}\')')).to.deep.equal([ [ tmpAuthor.Name, tmpAuthor.Name ] ], 'The script tags of the module stay.');
						pPict.MetaTemplate.addPattern('{~RecordScriptTexts:', '~}', (pHash, pRecord) => pRecord[pHash]);
						Expect(fRun('take(\'{~RecordScriptTexts:Name~}\')')).to.deep.equal([ [ tmpAuthor.Name ] ], 'A tag of the app is not the module\'s because its name begins like one.');
						/** @type {Array<string>} */
						const tmpWarnings = [];
						const tmpWarn = pPict.log.warn;
						pPict.log.warn = (pText) => tmpWarnings.push(String(pText));
						for (const tmpAddress of [ 'AppData.Nothing', 'AppData.Named', 'AppData.Named.Number', ' ' ])
						{
							tmpWarnings.length = 0;
							Expect(fRun(`take('{[${ tmpAddress }]}')`)).to.deep.equal([ [ '' ] ], `[${ tmpAddress }]`);
							Expect(tmpWarnings.some((pText) => pText.includes(`{[${ tmpAddress.trim() }]}`))).to.equal(true, `[${ tmpAddress }] is in the log`);
						}
						pPict.log.warn = tmpWarn;
						for (const tmpName of [ 'Left', 'Changed', 'Outer' ])
						{
							const tmpLink = fActions({ Label: 'Site', URL: `https://one.invalid/{~D:Record.Nothing~}{[AppData.${ tmpName }]}` });
							Expect(tmpLink.getAttribute('href')).to.equal(`https://one.invalid/${ tmpAuthor.Name }`, tmpName);
						}
					}
					for (const tmpOptions of [ {}, { Rich: true } ])
					{
						// Without a {~…~} tag it is the name of a field, and there is none. A rich card fetches a record that has an ID.
						for (const [ tmpURL, tmpAddress ] of [ [ '{[AppData.Site]}', '' ], [ '#/{[AppData.Site]}', '' ], [ 'javascript:{[AppData.Site]}', '{[AppData.Site]}' ] ])
						{
							const tmpLink = fActions({ Label: 'Site', URL: tmpURL }, { Name: tmpAuthor.Name }, tmpOptions);
							Expect(tmpLink.getAttribute('href')).to.equal(tmpAddress, `${ tmpURL } ${ JSON.stringify(tmpOptions) }`);
						}
					}
					const tmpFilterView = pPict.views['PRSP-FilterType-InternalJoinSelectedValueList'];
					const fShown = (pTemplate) =>
					{
						const tmpFilter = { ClauseAddress: 'Bundle.NoFilter', Label: 'Author', RemoteTable: 'Author', ExternalRecordDisplayTemplate: pTemplate };
						tmpFilterView.prepareRecord(tmpFilter);
						return pPict.parseTemplate(tmpFilter.ExternalRecordDisplayTemplate, tmpAuthor);
					};
					const tmpShown = tmpEscaped ? recordFieldText(pPict, tmpAuthor.Name) : tmpAuthor.Name;
					Expect(fShown('<b>{[AppData.Left]}</b>')).to.equal(`<b>${ tmpShown }</b>`);
					Expect(fShown('{[AppData.Markup]}')).to.equal(`<i>${ tmpShown }</i>`);
					Expect(fShown('{[AppData.Left]} {[\n\tAppData.Left\n]}')).to.equal(`${ tmpShown } ${ tmpShown }`, 'Two of them, one on lines of its own.');
					Expect(fShown('{~D:Record.Nothing:\n{[AppData.Left]}~} {~D:Record.Name~}')).to.equal(`\n{[AppData.Left]} ${ tmpShown }`, 'Inside of a tag it is text.');
					Expect(fShown('{~NE:Record.Name^{[one]} and {[two]}~}')).to.equal('{[one]} and {[two]}', 'Two of them in one tag.');
					Expect(fShown('{~D:Record.Name~} {[AppData.Left]} {~D:Record.Name~}')).to.equal(`${ tmpShown } ${ tmpShown } ${ tmpShown }`, 'Between two tags.');
					Expect(fShown('{[AppData.Later]}{~D:Record.Name~}')).to.equal(tmpShown, 'An address without a template writes nothing.');
					const tmpOwn = { Own: '{~D:Record.Name~}' };
					for (const tmpPlace of [ 'Context[1]', 'Scope', '__State' ])
					{
						Expect(pPict.parseTemplate(`{~RecordText:[${ tmpPlace }.Own]~}`, tmpAuthor, null, [ pPict, tmpOwn ], tmpOwn, tmpOwn)).to.equal(tmpShown, tmpPlace);
					}
					const fShownLater = (pTemplate) => new Promise((fResolve) =>
					{
						pPict.AppData.Later = pTemplate;
						pPict.parseTemplate('{~RecordText:[AppData.Later]~}', tmpAuthor, (pError, pText) => fResolve(pText));
					});
					Expect(await fShownLater('{[AppData.Markup]}')).to.equal(`<i>${ tmpShown }</i>`, 'With a callback too.');
					if (tmpEscaped)
					{
						// Where pict sees no tag: after another { when it has a callback, and where a {[ or a {< ends in the middle of one.
						for (const tmpBroken of
							[
								'{{~D:Record.Nothing:{[AppData.Left]} {[\nAppData.Left\n]}~}', '{{[{[AppData.Named["Own:Name"]]}', '{{<{[AppData.Named["Own:Name"]>}]}',
								'{[AppData.Left {~D:Record.IDAuthor~} {[AppData.Left]} {~D:Record.Nothing:{[AppData.Left]}~}', '{<{~D:Record.Nothing>} {[AppData.Left]} ~}',
							])
						{
							Expect(fShown(tmpBroken)).to.not.contain('<b>', tmpBroken);
							Expect(await fShownLater(tmpBroken)).to.not.contain('<b>', `${ tmpBroken } with a callback`);
						}
					}
				}));
		}

		for (const tmpEscaped of [ false, true ])
		{
			test(
				`a filter on a linked record gets no setting that it does not have, ${ tmpEscaped ? 'also with' : 'without' } RecordSetEscapeText`,
				() => withApp({ RecordSetEscapeText: tmpEscaped }, async (pPict) =>
				{
					// A view of the app's own can lay such a filter over its defaults, and an undefined one would replace them.
					for (const tmpType of [ 'InternalJoinSelectedValue', 'InternalJoinSelectedValueList', 'ExternalJoinSelectedValue', 'ExternalJoinSelectedValueList' ])
					{
						const tmpFilterView = pPict.views[`PRSP-FilterType-${ tmpType }`];
						const tmpFilter = { ClauseAddress: 'Bundle.NoFilter', Label: 'Author', RemoteTable: 'Author' };
						tmpFilterView.prepareRecord(tmpFilter);
						Expect(Object.keys(tmpFilter).filter((pKey) => tmpFilter[pKey] === undefined)).to.deep.equal([], tmpType);
						const tmpFull = { ClauseAddress: 'Bundle.NoFilter', Label: 'Author', RemoteTable: 'Author', SearchInputValue: 'a <b>', ExternalRecordDisplayTemplate: '{~D:Record.Data.Name~}' };
						tmpFilterView.prepareRecord(tmpFull);
						Expect([ tmpFull.SearchInputValue, tmpFull.ExternalRecordDisplayTemplate ]).to.deep.equal(tmpEscaped ? [ 'a &lt;b&gt;', '{~RecordText:D:Record.Data.Name~}' ] : [ 'a &#60;b&#62;', '{~D:Record.Data.Name~}' ], tmpType);
					}
				}));
		}

		for (const tmpRich of [ false, true ])
		{
			test(
				`a ${ tmpRich ? 'rich' : 'preview' } card: an address that the app wrote as a script gets the exact value, with RecordSetEscapeText`,
				() => withApp({ RecordSetEscapeText: true }, async (pPict) =>
				{
					const tmpAuthor = ROWS.Author[0];
					const tmpManager = pPict.providers.RecordSetCardManager;
					const OWN_SCRIPT = 'take(\'{~D:Record.Name~}\', {~D:Record.IDAuthor~}, \'{~RecordText:D:Record.Country~}\', \'{~RecordScriptText:D:Record.Name~}\')';
					tmpManager.registerCard('Author', { Title: 'Name', Actions: [ { Label: 'Link', URL: `javascript:${ OWN_SCRIPT }` }, { Label: 'Route', Route: ` JavaScript:${ OWN_SCRIPT }` } ] });
					tmpManager.openCard('Author', tmpAuthor, document.body, { Rich: tmpRich });
					await painted('.psrs-card-actions');
					const tmpLinks = Array.from(document.querySelectorAll('.psrs-card-actions a'));
					Expect(tmpLinks.length).to.equal(2);
					for (const tmpLink of tmpLinks)
					{
						/** @type {Array<any>} */
						let tmpTaken = [];
						// A browser decodes such an address before it runs it.
						(new Function('take', 'pwned', decodeURIComponent(tmpLink.getAttribute('href').replace(/^\s*javascript:/i, ''))))((...pArguments) => { tmpTaken = pArguments; }, () => { throw new Error('A script from a record ran.'); });
						Expect(tmpTaken).to.deep.equal([ tmpAuthor.Name, 7, tmpAuthor.Country, tmpAuthor.Name ]);
					}
				}));
		}

		test(
			'a preview card with links like the module\'s own in its Template: a link that the record makes a script has no address, with RecordSetEscapeText, and the app\'s own keeps it',
			() => withApp({ RecordSetEscapeText: true }, async (pPict) =>
			{
				const tmpManager = pPict.providers.RecordSetCardManager;
				tmpManager.registerCard('Author',
					{
						Title: 'Name', Template: '<div class="psrs-card-actions"><a class="psrs-card-action" href="#/help">Help</a></div>',
						Actions: [ { Label: 'Site', URL: 'Site' }, { Label: 'Open', URL: 'javascript:open(\'{~D:Record.IDAuthor~}\')' } ],
					});
				tmpManager.openCard('Author', Object.assign({}, ROWS.Author[0], { Site: 'javascript:pwned()' }), document.body);
				await painted('.psrs-card-actions');
				Expect(Array.from(document.querySelectorAll('.psrs-card-actions a')).map((pLink) => [ pLink.textContent, pLink.getAttribute('href') ])).to.deep.equal([ [ 'Help', '#/help' ], [ 'Site', null ], [ 'Open', 'javascript:open(\'7\')' ] ]);
			}));

		test(
			'{~RecordText:~} can stand in every template of the app\'s own, also where the whole is shown as text',
			() => withApp({ RecordSetEscapeText: true }, async (pPict) =>
			{
				const tmpAuthor = ROWS.Author[0];
				const tmpManager = pPict.providers.RecordSetCardManager;
				tmpManager.registerCard('Author', { Title: '{~RecordText:D:Record.Name~}', Subtitle: '{~RecordText:D:Record.Country~}!', Actions: [ { Label: 'Home', URL: '{~RecordText:D:Record.Home~}' } ] });
				for (const tmpRich of [ false, true ])
				{
					tmpManager.closeCard();
					tmpManager.openCard('Author', tmpAuthor, document.body, { Rich: tmpRich });
					await painted('.psrs-card-actions');
					Expect(document.querySelector('.psrs-card-title').textContent).to.equal(tmpAuthor.Name, `Rich: ${ tmpRich }`);
					Expect(document.querySelector('.psrs-card-subtitle').textContent).to.equal(`${ tmpAuthor.Country }!`);
					Expect(document.querySelector('.psrs-card-actions a').getAttribute('href')).to.equal(tmpAuthor.Home);
				}
				Expect(pPict.providers.RecordSetAssociationManager.composeChips([ { Template: '{~RecordText:D:Record.Country~}' } ], tmpAuthor)).to.deep.equal([ tmpAuthor.Country ]);
				Expect(pPict.parseTemplate('take({~RecordScriptArgument:D:Record.IDAuthor~}, {~RecordScriptArgument:D:Record.GUIDAuthor~})', tmpAuthor)).to.equal('take(7, \'author-7\')');
				const tmpConfig = pPict.PictSectionRecordSet.applyRecordText({ Entity: 'Author', TextTemplate: '{~RecordText:D:Record.Name~}', EntityTags: [ { Template: '{~RecordText:D:Record.Country~}' } ] });
				const tmpOption = tmpConfig.MapRecord(tmpAuthor);
				Expect(tmpOption.Text).to.equal(tmpAuthor.Name, 'The picker escapes the name of a choice itself.');
				Expect(tmpOption.Tags).to.deep.equal([ recordFieldText(pPict, tmpAuthor.Country) ]);
				const tmpFilterView = pPict.views['PRSP-FilterType-InternalJoinSelectedValueList'];
				tmpFilterView.options.EntityInputType = 'Picker';
				const tmpFilter = { ClauseAddress: 'Bundle.NoFilter', Label: 'Author', RemoteTable: 'Author', EntityListEntryTemplate: '{~RecordText:D:Record.Name~}' };
				tmpFilterView.prepareRecord(tmpFilter);
				Expect(tmpFilter.ClauseDescriptor.PictForm.TextTemplate).to.equal('{~D:Record.Name~}');
			}));

		for (const tmpEscaped of [ false, true ])
		{
			test(
				`the cells of the associate, matrix and unlink screens ${ tmpEscaped ? 'have a title of their own with RecordSetEscapeText' : 'take their title from the value, also when the app draws the rows' }`,
				() => withApp({ RecordSetEscapeText: tmpEscaped }, async (pPict) =>
				{
					const tmpColumn = { Key: 'Name', Template: '<b class="own">{~D:Record.Name~}</b>' };
					Expect(Object.keys(recordCell(pPict, tmpColumn, { Name: 'Ann' }))).to.deep.equal(tmpEscaped ? [ 'Value', 'Title' ] : [ 'Value' ]);
					Expect(recordCell(pPict, { Template: '\n\t<b>"{~D:Record.Name~}"</b>\n' }, { Name: 'Ann' }).Title).to.equal(tmpEscaped ? '&quot;Ann&quot;' : undefined);
					for (const [ tmpName, tmpTitle ] of [ [ '5 < x and y > 3', '5 < x and y > 3' ], [ 'a <-> b', 'a <-> b' ], [ '<!-- x --><BR/>Ann</b>', 'Ann' ] ])
					{
						Expect(recordCell(pPict, tmpColumn, { Name: tmpName }).Title).to.equal(tmpEscaped ? tmpTitle : undefined);
					}
					for (const tmpScreen of [ 'AssociateBulk', 'AssociateMatrix', 'AssociateUnlink' ])
					{
						const tmpCell = pPict.parseTemplateByHash(`PRSP-${ tmpScreen }-Cell`, tmpEscaped ? recordCell(pPict, tmpColumn, { Name: 'Ann' }) : { Value: 'Ann' });
						Expect(tmpCell).to.equal(tmpEscaped ? '<td title="Ann"><b class="own">Ann</b></td>' : '<td title="Ann">Ann</td>', tmpScreen);
					}
				}));
		}

		test(
			'a value for a script, an argument or an element\'s ID is handed on as it is, and made safe with RecordSetEscapeText',
			() =>
			{
				const tmpOff = { settings: {} };
				const tmpOn = { settings: { RecordSetEscapeText: true } };
				for (const fMake of [ recordFieldText, recordScriptText, recordScriptArgument, recordElementID ])
				{
					for (const tmpValue of [ HOSTILE_TEXT, HOSTILE_KEY, 5, '5', '', null, undefined, false ])
					{
						Expect(fMake(tmpOff, tmpValue)).to.equal(tmpValue);
					}
				}
				for (const tmpValue of [ HOSTILE_TEXT, HOSTILE_KEY, 'line\nbreak\u2028', '\u{1F600}', '{~D:AppData~}', 'GUID-1', '' ])
				{
					Expect(recordScriptText(tmpOn, tmpValue)).to.not.match(/['"<>&\\\n\u2028{~](?!u[0-9a-f]{4})/);
					Expect(new Function(`return '${ recordScriptText(tmpOn, tmpValue) }';`)()).to.equal(tmpValue);
					Expect(new Function(`return ${ recordScriptArgument(tmpOn, tmpValue) };`)()).to.equal(tmpValue);
					Expect(recordElementID(tmpOn, tmpValue)).to.match(/^[\w-]*$/);
				}
				Expect(recordScriptText(tmpOn, 5)).to.equal('5');
				Expect(recordScriptArgument(tmpOn, 5)).to.equal(5);
				Expect(recordElementID(tmpOn, 5)).to.equal('5');
				Expect([ 'a b', 'a_b', 'a_20_b' ].map((pValue) => recordElementID(tmpOn, pValue))).to.deep.equal([ 'a_20_b', 'a_5f_b', 'a_5f_20_5f_b' ], 'Different values stay different.');
				Expect([ recordFieldText, recordScriptText, recordScriptArgument ].map((fMake) => fMake(tmpOn, null))).to.deep.equal([ null, null, null ]);
				Expect(recordFieldText(tmpOn, HOSTILE_TEXT)).to.equal('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;Sons&quot; &#39;n&#39; \\co %27');
			});
	}
);

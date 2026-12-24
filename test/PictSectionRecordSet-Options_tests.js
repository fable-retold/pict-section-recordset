/*
	The options that change what the module does (source/RecordSet-Options.js) are off until an app asks for them, for one record
	set or for the whole app.
*/

const Chai = require('chai');
const Expect = Chai.expect;

const libPict = require('pict');

const { isOptedIn, recordText, recordTemplates, plainText, addRecordTextTags } = require('../source/RecordSet-Options.js');

suite
(
	'PictSectionRecordSet Options',
	() =>
	{
		test(
			'an option is off until it is set to true, as a boolean or as text',
			() =>
			{
				Expect(isOptedIn({ settings: {} }, 'SomeOption')).to.equal(false);
				Expect(isOptedIn({}, 'SomeOption', undefined)).to.equal(false);
				for (const [ tmpValue, tmpOn ] of [ [ true, true ], [ 'true', true ], [ false, false ], [ 'false', false ], [ 1, false ], [ 'yes', false ], [ null, false ], [ undefined, false ] ])
				{
					Expect(isOptedIn({ settings: { SomeOption: tmpValue } }, 'SomeOption')).to.equal(tmpOn, `app settings: ${ tmpValue }`);
					Expect(isOptedIn({ settings: {} }, 'SomeOption', { SomeOption: tmpValue })).to.equal(tmpOn, `record set: ${ tmpValue }`);
				}
			});

		test(
			'what a record set says about an option counts for it, whatever the app says',
			() =>
			{
				Expect(isOptedIn({ settings: { SomeOption: true } }, 'SomeOption', { SomeOption: false })).to.equal(false);
				Expect(isOptedIn({ settings: { SomeOption: false } }, 'SomeOption', { SomeOption: true })).to.equal(true);
				Expect(isOptedIn({ settings: { SomeOption: true } }, 'SomeOption', { RecordSet: 'Book' })).to.equal(true);
			});

		test(
			'a record set can be given by its name',
			() =>
			{
				const tmpPict = { settings: { SomeOption: true }, PictSectionRecordSet: { recordSetProviderConfigurations: { Book: { SomeOption: false }, Author: {} } } };
				Expect(isOptedIn(tmpPict, 'SomeOption', 'Book')).to.equal(false);
				Expect(isOptedIn(tmpPict, 'SomeOption', 'Author')).to.equal(true);
				Expect(isOptedIn(tmpPict, 'SomeOption', 'Unknown')).to.equal(true);
				Expect(isOptedIn({ settings: {} }, 'SomeOption', 'Book')).to.equal(false, 'Without a record set section there is only the app.');
			});

		test(
			'a record\'s text is handed on as it is, and escaped with RecordSetEscapeText',
			() =>
			{
				const tmpText = '<b>"Sons" & \'co\'</b>';
				const tmpRecord = { Any: 'value' };
				Expect(recordText({ settings: {} }, tmpText)).to.equal(tmpText);
				Expect(recordText({ settings: {} }, tmpRecord)).to.equal(tmpRecord);
				Expect(recordText({ settings: { RecordSetEscapeText: true } }, tmpText)).to.equal('&lt;b&gt;&quot;Sons&quot; &amp; &#39;co&#39;&lt;/b&gt;');
				Expect(recordText({ settings: { RecordSetEscapeText: true } }, null)).to.equal('null');
			});

		test(
			'the templates of a view are handed on as they are, and have other pieces in them with RecordSetEscapeText',
			() =>
			{
				const tmpOn = { settings: { RecordSetEscapeText: true } };
				const tmpTemplates = [ { Hash: 'Row', Template: '<b>{~D:A~}</b><i>{~D:A~}</i>{~D:B~}' }, { Hash: 'Empty' } ];
				const tmpBefore = JSON.parse(JSON.stringify(tmpTemplates));
				const tmpPieces = [ [ '{~D:A~}', '{~X:A~}' ], [ '{~D:B~}', '{~X:B~}' ] ];
				Expect(recordTemplates({ settings: {} }, tmpTemplates, tmpPieces)).to.equal(tmpTemplates);
				Expect(recordTemplates(tmpOn, tmpTemplates, tmpPieces)).to.deep.equal([ { Hash: 'Row', Template: '<b>{~X:A~}</b><i>{~X:A~}</i>{~X:B~}' }, { Hash: 'Empty' } ]);
				Expect(tmpTemplates).to.deep.equal(tmpBefore, 'An app can have the same templates in another view.');
				Expect(recordTemplates(tmpOn, undefined, tmpPieces)).to.equal(undefined);
			});

		for (const tmpEscaped of [ false, true ])
		{
			test(
				`the tags of the app's own that have the names of the two for scripts ${ tmpEscaped ? 'make room for the module\'s with RecordSetEscapeText' : 'stay' }`,
				() =>
				{
					const tmpPict = new libPict({ RecordSetEscapeText: tmpEscaped });
					const TAGS = '{~RecordText:D:Record.Name~}|{~RecordScriptText:D:Record.Name~}|{~RecordScriptArgument:D:Record.Name~}';
					addRecordTextTags(tmpPict);
					const tmpOfTheModule = tmpEscaped ? '&lt;b&gt;|\\u003cb\\u003e|\'\\u003cb\\u003e\'' : '<b>|<b>|<b>';
					Expect(tmpPict.parseTemplate(TAGS, { Name: '<b>' })).to.equal(tmpOfTheModule);

					for (const tmpTag of [ 'RecordText', 'RecordScriptText', 'RecordScriptArgument' ])
					{
						tmpPict.MetaTemplate.addPatternBoth(`{~${ tmpTag }:`, '~}', () => 'OWN', (pHash, pData, fCallback) => fCallback(null, 'OWN'));
					}
					addRecordTextTags(tmpPict);
					Expect(tmpPict.parseTemplate(TAGS, { Name: '<b>' })).to.equal(tmpEscaped ? tmpOfTheModule : '<b>|OWN|OWN');
				});
		}

		test(
			'a text from a link loses the characters that mean something in markup, in a script or in a template',
			() =>
			{
				Expect(plainText({ Label: '<b>"It\'s" & `{~D:X~}`</b>\\', Lines: [ 'one\n\ttwo\u0000', 5, null ] })).to.deep.equal({ Label: 'bIts  ~D:X~/b', Lines: [ 'onetwo', 5, null ] });
			});
	}
);

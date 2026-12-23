/*
	The options that change what the module does (source/RecordSet-Options.js) are off until an app asks for them, for one record
	set or for the whole app.
*/

const Chai = require('chai');
const Expect = Chai.expect;

const { isOptedIn, recordText } = require('../source/RecordSet-Options.js');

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
	}
);

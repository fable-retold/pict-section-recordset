/*
	The options that change what the module does (source/RecordSet-Options.js) are off until an app asks for them, for one record
	set or for the whole app.
*/

const Chai = require('chai');
const Expect = Chai.expect;

const libPict = require('pict');

const { isOptedIn, recordText, recordTemplates, recordTextTemplate, recordScriptTemplate, textTemplate, plainText, plainLabel, plainNumber, lookAlike, linkText, linkedText, originalText, requestText, attributeTextTemplate, filterViewHash, mapTexts, textsOf, addRecordTextTags } = require('../source/RecordSet-Options.js');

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
					Expect(tmpPict.parseTemplate('{~RecordScriptText:D:Record.Name~}', { Name: 'a b.c,d-e:f_g' })).to.equal('a b.c,d-e:f_g');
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
				// The names of what is inside are from the link too.
				Expect(plainText({ '<b>': { '"x"': [ { '\'y\'': 1 } ] } })).to.deep.equal({ b: { x: [ { y: 1 } ] } });
			});

		test(
			'the tags for a text from a link stay in a template of the app\'s own that is for text, and in one for a script',
			() =>
			{
				const tmpOn = { settings: { RecordSetEscapeText: true } };
				const tmpText = '{~D:Record.A~} {~PRSP-Text:D:Record.B~} {~RecordText:D:Record.C~}';
				Expect(recordTextTemplate(tmpOn, tmpText)).to.equal('{~RecordText:D:Record.A~} {~PRSP-Text:D:Record.B~} {~RecordText:D:Record.C~}');
				Expect(recordTextTemplate(tmpOn, '{~RecordTexts:D:Record.A~} {~PRSP-Texts:D:Record.B~}')).to.equal('{~RecordText:RecordTexts:D:Record.A~} {~RecordText:PRSP-Texts:D:Record.B~}');
				// The template of a chosen record goes through both. A second time changes nothing.
				const fBoth = (pTemplate) => attributeTextTemplate(new libPict({}), recordTextTemplate(tmpOn, pTemplate));
				const tmpBoth = fBoth('<a title="{~D:Record.A~} {[Record.B]}">{~D:Record.C~}</a>');
				Expect(tmpBoth).to.equal('<a title="{~PRSP-Attribute:RecordText:D:Record.A~} {~PRSP-Attribute:RecordText:[Record.B]~}">{~RecordText:D:Record.C~}</a>');
				Expect(fBoth(tmpBoth)).to.equal(tmpBoth);
				const tmpScript = 'go({~PRSP-ScriptArgument:D:Record.A~}, \'{~RecordScriptText:D:Record.B~}\', {~RecordScriptArgument:D:Record.C~}, \'{~D:Record.D~}\')';
				Expect(recordScriptTemplate(tmpOn, tmpScript)).to.equal(tmpScript.replace('{~D:Record.D~}', '{~RecordScriptText:D:Record.D~}'));
				// Where the whole of it is written as text, the tag inside counts.
				Expect(textTemplate(tmpOn, tmpText)).to.equal('{~D:Record.A~} {~D:Record.B~} {~D:Record.C~}');
				for (const fTemplate of [ recordTextTemplate, recordScriptTemplate, textTemplate ])
				{
					Expect(fTemplate({ settings: {} }, tmpText)).to.equal(tmpText);
					Expect(fTemplate(tmpOn, undefined)).to.equal(undefined);
				}
			});

		test(
			'a date or a number from a link has a look-alike for all punctuation that none is written with',
			() =>
			{
				for (const tmpText of [ '2026-01-01', '2026-01-01T10:30:59.123+02:00', '2026-01-01T00:00:00Z', '1/2/2026 9:05 am', '-1,234.50', '1e-5', 'true', '', 'ID_5', '\u0661\u0662', '1\n2\t3' ])
				{
					Expect(plainNumber(tmpText)).to.equal(tmpText);
				}
				for (const [ tmpText, tmpExpected ] of [ [ '1);call(\'x\');//', '1)^;^call(^\'^x\'^)^;^//' ], [ 'javascript:call', 'javascript:^call' ], [ '::1:2', ':^:^1:2' ], [ '<0.01', '<^0.01' ], [ '{~D:X~}', '{^~^D:^X~^}^' ] ])
				{
					Expect(plainNumber(tmpText)).to.equal(fLinked(tmpExpected));
					Expect(originalText(plainNumber(tmpText))).to.equal(tmpText);
				}
			});

		for (const tmpEscaped of [ false, true ])
		{
			test(
				`a text from a link shows as it is on the page ${ tmpEscaped ? 'with' : 'without' } RecordSetEscapeText`,
				() =>
				{
					const tmpPict = { settings: { RecordSetEscapeText: tmpEscaped } };
					const fShown = (pText) => String(pText).replace(/&(lt|gt|quot|amp);/g, (pMatch, pName) => ({ lt: '<', gt: '>', quot: '"', amp: '&' }[pName])).replace(/&#(\d+);/g, (pMatch, pNumber) => String.fromCharCode(pNumber));
					for (const tmpText of [ '<img src=x>', 'a > b', 'a <b', '5" x', 'O\'Neil', 'Salt & "Pepper"', '`x`', '' ])
					{
						Expect(linkText(tmpPict, tmpText)).to.not.match(/[<>"']/);
						Expect(fShown(linkText(tmpPict, tmpText))).to.equal(tmpText);
					}
					// Without markup in it, a text is as it was before, also one that is no text.
					for (const tmpValue of [ 'R&D', '&lt;i&gt;', 5, null, undefined, true ])
					{
						Expect(linkText(tmpPict, tmpValue)).to.equal((tmpEscaped && (tmpValue !== null) && (tmpValue !== undefined)) ? recordText(tmpPict, tmpValue) : tmpValue);
					}
				});

			test(
				`the tags for a text from a link write no markup and no script ${ tmpEscaped ? 'with' : 'without' } RecordSetEscapeText, also with a template at an address`,
				() =>
				{
					const tmpPict = new libPict({ RecordSetEscapeText: tmpEscaped });
					addRecordTextTags(tmpPict);
					tmpPict.AppData.Line = '<b>{~D:Record.Value~}</b>';
					const tmpRecord = { Value: '<i>\' "--></i>', ID: 'x\');call(\'', Number: 12 };
					const fText = (pText) => linkText(tmpPict, pText);
					Expect(tmpPict.parseTemplate('{~PRSP-Text:D:Record.Value~}', tmpRecord)).to.equal(fText(tmpRecord.Value));
					Expect(tmpPict.parseTemplate('{~PRSP-Text:[AppData.Line]~}', tmpRecord)).to.equal(fText(`<b>${ tmpRecord.Value }</b>`));
					Expect(tmpPict.parseTemplate('{~PRSP-Comment:D:Record.Value~}', tmpRecord)).to.equal('<i\\u003e\' "--\\u003e</i\\u003e');
					Expect(tmpPict.parseTemplate('{~PRSP-ScriptArgument:D:Record.Number~}', tmpRecord)).to.equal('12');
					for (const [ tmpTag, tmpValue ] of [ [ 'D:Record.ID', tmpRecord.ID ], [ '[AppData.Line]', `<b>${ tmpRecord.Value }</b>` ] ])
					{
						const tmpArgument = tmpPict.parseTemplate(`{~PRSP-ScriptArgument:${ tmpTag }~}`, tmpRecord);
						Expect(tmpArgument).to.match(/^'[\w .:,\\-]*'$/);
						Expect((new Function(`return ${ tmpArgument };`))()).to.equal(tmpValue);
					}
				});
		}

		test(
			'a label of a link reads the same, without a character that means something in markup, in a script or in a template',
			() =>
			{
				Expect(plainLabel({ 'a"b': [ '<b>"It\'s" & `{~D:X~}`</b>\\', 'R&D & co\n\tx', 5, null ] })).to.deep.equal(
					{ 'a\u201Db': [ '\uFF1Cb\uFF1E\u201DIt\u2019s\u201D & \uFF40\uFF5B~D:X~\uFF5D\uFF40\uFF1C/b\uFF1E\uFF3C', 'R\uFF06D & co  x', 5, null ] });
			});

		test(
			'a filter is drawn by the view that its CustomFilterViewHash names only when it has one and the view is there',
			() =>
			{
				const tmpPict = { views: { 'PRSP-FilterType-Bars-Mine': {}, 'PRSP-FilterType-Bars-undefined': {} } };
				Expect(filterViewHash(tmpPict, { Type: 'StringMatch', FilterRenderType: 'Bars', CustomFilterViewHash: 'Mine' })).to.equal('PRSP-FilterType-Bars-Mine');
				Expect(filterViewHash(tmpPict, { Type: 'Bars', CustomFilterViewHash: 'Other' })).to.equal('PRSP-FilterType-Bars');
				Expect(filterViewHash(tmpPict, { Type: 'Bars' })).to.equal('PRSP-FilterType-Bars');
			});

		// In the texts below, a character with ^ behind it is one that gets a look-alike.
		const MARK = '\u{E01EF}';
		const fLinked = (pText) => pText.replace(/(.)\^/g, (pMatch, pCharacter) => lookAlike(pCharacter) + MARK);
		const fAll = (pText, fChange) => mapTexts(pText, fChange, (pName) => fChange(pName, true));

		test(
			'what a filter in a link looks for gets a look-alike for each character that could begin more than text, and for no other',
			() =>
			{
				for (const [ tmpKind, tmpTexts ] of Object.entries(
					{
						'the < of a tag': [ '<^b>', '<^/b>', '<^!--', '<^!doctype html>', '<^?xml ?>', 'a<^', '<^\nb>', '<^\u0000b>', '<^\uFF49mg>', '<^\uDB40b>', '<<^b>', '<^b><^i>', '<^Img src=x>', '< <^a>' ],
						'the { of a template': [ '{^~D:Record.Name~}', '{^[Record.Name]}', '{^<^b>}', '{^<2>}', '{^', '{^/', '{^{^', '{^:', '{^\n~D:X~}', '{^\r\n\n[X]}', '{^\n', 'x {^~D:A~} {^~D:B~}', '{^\uFF5E~D:X~}', '{^\n\uFF3B', '{^\uDB40~D:X~}' ],
						'the & of a character reference': [ '&^#60;', '&^#x3c;', '&^#', '&^lt;', '&^lt', '&^LT', '&^ltx', '&^gt', '&^amp', '&^AMP;lt;', '&^AMP#60;', '&^GT', '&^quot', '&^QUOT', '&^lbrace;', '&^colon;', '&^Tab;', '&^a1;', '&^ab;', '&&^lt;', '&^\n#60;', '&^l\nt', '&^\u0000#60;', '&^l\nbrace;', '&^a\n1\n;' ],
						'the : of a script address': [ 'javascript:^x', ' JavaScript:^x', '\u0001\n javascript:^x', 'java\nscript:^x', 'j a\tvascript :^x', 'javascript:^a:b', '\u00A0javascript:^x', '\uFEFF javascript:^x', '\u3000\u2028javascript:^x', '&nbspjavascript:^x', ' &n\nbsp&nbsp javascript:^x' ],
						'the [ of a link in Markdown': [ '[^x](y)', '[^a] [^x](y)', '![^x](y)', '[^x]: y', '[^x]\n(y)', '[^x]\r\n: y', '[^a] [^b][^1](c)', '{"a":"[^x](y)"}', '[^x]\u0000(y)' ],
						'the < of a tag in JSON, which stays JSON': [ '{"a":"<^b>"}', '["<^b>","{^~D:X~}"]' ],
						'a text that is JSON once it has been in a box or a page': [ '{^"a\'b":\n{"c":"d\ne"}}', '{^"a":"\\u003c\r\nb>"}', '{^"a\u0000":"\\u003cb>","a":1}', '"^\\u003c\u0000b>"', '{^"a":"\\\nu003cb>"}', '&nbsp{^"a\'b":1}', '&nbsp{^"a\'b":1}&nbsp', '{^"a":"&nbspjavascript:x"}' ],
						'a harmful text in JSON under a name that comes twice': [ '{^"a":"\\u003cb>","a":1}', '{^"a\u0085":"\\u003cb>","a":1}', '[^{"a":1},{"a":[],"a" : {"b":"\\u007b~D:X~}"},"a":0}]' ],
						'a JSON text with a harmful name or text': [ '{^"a\'b" \t: 1}', '{^"a\'b":1}', '{^"a(b":1}', '[^{"a\'b":1}]', ' {^"a":{"b\\"c":1}}', '{^"a":"\\u003cb>"}', '[^"\\u003cb>"]', '{^"\\u0027":1}', '{^"a":"\\u007b~D:X~}"}', '\uFEFF{^"a(b":1}', '\u00A0 [^{"a(b":1}] ', '{^"a\'b":1,"c":"]("}', '{^"a":"\\u003cb>","c":"]("}', '{^"a\'b":"[^x](y)"}', '{^"a":"\\u007b\\udb40\\uddef~D:X~}"}', '{^"a":"\\u007b\\uff5e\\udb40\\uddefD:X~}"}' ],
						'a text in quotes that is one in JSON': [ '"^\\u003cb>"', ' "^\\u0026lt;" ', '"^\\u007b~D:X~}"' ],
						nothing:
						[
							'', ' ', 'R&D', 'AT&T', 'AT&T; x', 'R&D;', '&a\n;', '[WIP] (draft)', 'Report [final] (2).pdf', '[1080p][x264]', '{\u00DC}', '{\u65E5}', '{\uD83D\uDE00}', '{\uFF00~}', '{\uFF5F~}', 'Smith & Co', 'a=1&b=2', '?a=1&copy=2', '&', '&;', '& lt;', '&b c', '<2mm', 'a < b', '<=5', 'a > b', 'O\'Brien', '3/4"', '`x`', '(a)', 'a;b', '50%', '\\', '^', '<\u00DC>', '<\u65E5>', 'p<\u03B1', '<-', '<~', '<]', '<\\',
							'{\n\t"a": 1,\n\t"b c": [ 1, "2" ]\n}', '&nbsp{"a":1}', '{"a":"b\nc","d":"\\"e\\" \\\\ \\n"}', '{"a":"b :","c":":"}', '{"a":"x\u0000y"}',
							// No JSON, but with a part that would be a harmful text in JSON, or none at all.
							'see "\\u003cb>"', 'see "C:\\dir"', '{"a":"\\u003cb>"', '["\\q","\\u003cb>"]',
							'{brace}', '{ x }', '{}', '{"Name":"x","List":[1,"O\'Neil",{"First-Name":"a","a.b/c: d":2}]}', '["a","b"]', '[1,2]', 'x[0]', '[a] b', '[ a, b', '{"a":', '"Quoted" title', '"Quoted"', '"R&D"', '"', '${amount}', 'see javascript: x', 'javascripts:x', 'a:b', '\uFF1Cb>', '\uFF1A', 'two\nlines', '{\n  "a": 1\n}',
						],
					}))
				{
					for (const tmpText of tmpTexts)
					{
						const tmpInLink = tmpText.replace(/(.)\^/g, '$1');
						const tmpOnPage = (tmpText === '^') ? tmpText : fLinked(tmpText);
						Expect(JSON.stringify(linkedText((tmpText === '^') ? tmpText : tmpInLink))).to.equal(JSON.stringify(tmpOnPage), tmpKind);
						// It can be turned back, also when it has come with a link a second time.
						Expect(originalText(tmpOnPage)).to.equal((tmpText === '^') ? tmpText : tmpInLink, tmpKind);
						Expect(originalText(linkedText(tmpOnPage))).to.equal((tmpText === '^') ? tmpText : tmpInLink, tmpKind);
					}
				}
				// A link can bring look-alikes and marks itself, also around a line break that a box leaves out. No template comes of them in a request.
				for (const tmpText of [ `{${ MARK }~D:X~}`, `{\uFF5E${ MARK }D:X~}`, `{${ MARK }${ MARK }[X]}`, `{\n${ MARK }<x>}`, `{\r\n\uFF3B${ MARK }X]}`, `{\uDB40${ MARK }\uDDEF~D:X~}`, `{\uDB40\n\uDDEF~D:X~}`, `\uFF5B${ MARK }~D:X~}` ])
				{
					Expect(linkedText(tmpText).startsWith(lookAlike('{') + MARK)).to.equal(true, JSON.stringify(tmpText));
					for (const tmpOnPage of [ linkedText(tmpText), linkedText(tmpText).replace(/[\r\n]/g, ''), linkedText(linkedText(tmpText)) ])
					{
						Expect(requestText(tmpOnPage)).to.match(/^%7B[^{]*$/, JSON.stringify(tmpText));
					}
				}
				// More levels than a page can go through.
				const tmpDeep = `${ '['.repeat(100000) }"<"${ ']'.repeat(100000) }`;
				Expect(linkedText(tmpDeep).startsWith(`\uFF3B${ MARK }[`)).to.equal(true);
			});

		test(
			'the name of a field from a link has a look-alike for all punctuation but + , - . / : and _',
			() =>
			{
				const tmpAll = Array.from({ length: 95 }, (pNothing, pIndex) => String.fromCharCode(32 + pIndex));
				Expect(tmpAll.filter((pCharacter) => linkedText(pCharacter, true) === pCharacter).join('')).to.equal(' +,-./0123456789:ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz');
				const tmpValue = { 'a\');b': [ { '<i>': '<i>', Plain: 'R&D' }, 5, null, true ] };
				const tmpOnPage = fAll(tmpValue, linkedText);
				Expect(tmpOnPage).to.deep.equal({ [fLinked('a\'^)^;^b')]: [ { [fLinked('<^i>^')]: fLinked('<^i>'), Plain: 'R&D' }, 5, null, true ] });
				Expect(fAll(tmpOnPage, originalText)).to.deep.equal(tmpValue);
			});

		test(
			'a text from a link goes out as it was, and in a request pict finds no template in it',
			() =>
			{
				Expect(requestText(fLinked('A {^~D:X~} {brace} <^b> &^lt; [^x](y) javascript:x'))).to.equal('A %7B~D:X~} {brace} <b> &lt; [x](y) javascript:x');
				Expect(requestText(fLinked('{^~D:X~} {^~D:Y~}'))).to.equal('%7B~D:X~} %7B~D:Y~}');
				for (const tmpOther of [ 'A {~D:X~}', '', '\uFF1Cb\uFF1E', '\uFF5B', 5, null, undefined, true ])
				{
					Expect(requestText(tmpOther)).to.equal(tmpOther, 'What somebody types is not from a link.');
					Expect(originalText(tmpOther)).to.equal(tmpOther);
				}
				// Somebody can take the look-alike out of a box and leave the mark, or put something else there.
				Expect(originalText(`a${ MARK }b${ MARK }`)).to.equal('ab');
				const tmpObject = {};
				Expect(originalText(tmpObject)).to.equal(tmpObject);
			});

		test(
			'in a template of the app\'s own, the tags in the quotes of an attribute get theirs, and no other',
			() =>
			{
				const tmpPict = new libPict({});
				addRecordTextTags(tmpPict);
				tmpPict.MetaTemplate.addPattern('{~-own:', '~}', (pHash) => `[${ pHash }]`);
				for (const [ tmpTemplate, tmpExpected ] of
					[
						[ '<a title="{~D:Record.A~}">{~D:Record.A~}</a>', '<a title="{~PRSP-Attribute:D:Record.A~}">{~D:Record.A~}</a>' ],
						[ '<a title=\'x "{~D:Record.A~}" {~D:Record.B~}\' {~D:Record.C~}>', '<a title=\'x "{~PRSP-Attribute:D:Record.A~}" {~PRSP-Attribute:D:Record.B~}\' {~D:Record.C~}>' ],
						[ '<a title={~D:Record.A~} class="b">', '<a title={~D:Record.A~} class="b">' ],
						[ '"{~D:Record.A~}" 5\' {~D:Record.B~} <b>it\'s {~D:Record.C~}</b>', '"{~D:Record.A~}" 5\' {~D:Record.B~} <b>it\'s {~D:Record.C~}</b>' ],
						[ '<a title="a > b {~D:Record.A~}" x="{~D:Record.C~}">{~D:Record.B~}</a>', '<a title="a > b {~PRSP-Attribute:D:Record.A~}" x="{~PRSP-Attribute:D:Record.C~}">{~D:Record.B~}</a>' ],
						// Only a quote after a = begins a value.
						[ '<td class="x"">{~T:X~}</td>', '<td class="x"">{~T:X~}</td>' ],
						[ '<input placeholder=Don\'t><b>{~T:X~}</b> <!-- <b it\'s --><i>{~T:X~}</i>', '<input placeholder=Don\'t><b>{~T:X~}</b> <!-- <b it\'s --><i>{~T:X~}</i>' ],
						[ '<td class="x""><i title="{~D:Record.A~}">', '<td class="x""><i title="{~PRSP-Attribute:D:Record.A~}">' ],
						[ '<a title = "{~D:Record.A~}" x =\n\'b="{~D:Record.B~}"\' y="c=" z="{~D:Record.C~}">', '<a title = "{~PRSP-Attribute:D:Record.A~}" x =\n\'b="{~PRSP-Attribute:D:Record.B~}"\' y="c=" z="{~PRSP-Attribute:D:Record.C~}">' ],
						// An address gives a template, which can write the text of a link too.
						[ '<a title="{[Record.A]} {[ Record.B ]}">{[Record.C]}</a>', '<a title="{~PRSP-Attribute:[Record.A]~} {~PRSP-Attribute:[ Record.B ]~}">{[Record.C]}</a>' ],
						// This one only writes a text of the template, which can end the attribute to begin another one.
						[ '<a class="x{~NE:Record.A^" data-on="1~}{~NotEmpty:Record.A^" b="2~}">', '<a class="x{~NE:Record.A^" data-on="1~}{~NotEmpty:Record.A^" b="2~}">' ],
						[ '1 < 2 "{~D:Record.A~}"', '1 < 2 "{~D:Record.A~}"' ],
						// Outside of a tag, it begins none.
						[ 'x="{~D:Record.A~}" 1 < 2 x="{~D:Record.B~}" <b>x="{~D:Record.C~}"</b>', 'x="{~D:Record.A~}" 1 < 2 x="{~D:Record.B~}" <b>x="{~D:Record.C~}"</b>' ],
						// Behind a value that ends with a =, and behind a = with a space, the text of the element is text.
						[ '<a title = "x" href="?q=">{~T:X~}</a>', '<a title = "x" href="?q=">{~T:X~}</a>' ],
						// Only {~…~}, {[…]} and {<…>} are tags, each up to its own end.
						[ '{a <a title="{~D:Record.A~}">]}', '{a <a title="{~PRSP-Attribute:D:Record.A~}">]}' ],
						[ '{[Record.T} <a title="{~D:Record.A~}">]}', '{[Record.T} <a title="{~D:Record.A~}">]}' ],
						[ '{[Record.T] <a title="{~D:Record.A~}">]}', '{[Record.T] <a title="{~D:Record.A~}">]}' ],
						// Only these three names begin a tag that stays.
						[ '<a title="{~PRSPOwn:A~}{~NEOwn:A~}{~NotEmptyOwn:A~}">', '<a title="{~PRSP-Attribute:PRSPOwn:A~}{~PRSP-Attribute:NEOwn:A~}{~PRSP-Attribute:NotEmptyOwn:A~}">' ],
						// A tag ends at the first ~}, also when another one begins in it.
						[ '<a title="{~D:Record.A:{~D:Record.B~}~}{~-own:{~NE:A~}">', '<a title="{~PRSP-Attribute:D:Record.A:{~D:Record.B~}~}{~PRSP-Attribute:-own:{~NE:A~}">' ],
						[ '<a title="{~D:Record.A:{~5 {~D:Record.B~}">', '<a title="{~PRSP-Attribute:D:Record.A:{~5 {~D:Record.B~}">' ],
						// What begins like a tag and is none, is text.
						[ '{~some: {~text {~5 mm} <a data-b="{~5" title="{~D:Record.A~}">', '{~some: {~text {~5 mm} <a data-b="{~5" title="{~PRSP-Attribute:D:Record.A~}">' ],
						[ '<a title="{~-no:A~} {~D:Record.A~}">', '<a title="{~-no:A~} {~PRSP-Attribute:D:Record.A~}">' ],
						[ '{~5 ~ 6 mm} <a title="{~D:Record.A~}">', '{~5 ~ 6 mm} <a title="{~PRSP-Attribute:D:Record.A~}">' ],
						// The app can add this one later.
						[ '<a title="{~Later:A~B {C}~}">', '<a title="{~PRSP-Attribute:Later:A~B {C}~}">' ],
						// An attribute whose element is in another template is not seen.
						[ 'title="{~D:Record.A~}"> <a title="{~D:Record.B~}">', 'title="{~D:Record.A~}"> <a title="{~PRSP-Attribute:D:Record.B~}">' ],
						// {<...>} is a template of its own, and its < and > are no element.
						[ '<a {<data-a="1">} title="{~D:Record.A~}">{~D:Record.B~}</a>', '<a {<data-a="1">} title="{~PRSP-Attribute:D:Record.A~}">{~D:Record.B~}</a>' ],
						[ '<a title="{<{~D:Record.A~}>} {~D:Record.B~}">{<x="{~D:Record.C~}">}</a>', '<a title="{<{~PRSP-Attribute:D:Record.A~}>} {~PRSP-Attribute:D:Record.B~}">{<x="{~D:Record.C~}">}</a>' ],
						// It cannot have another one in it, so that is an element.
						[ '{<a>} {< {<a title="{~D:Record.A~}">} data-b="{~D:Record.B~}">{~D:Record.C~}</a>', '{<a>} {< {<a title="{~PRSP-Attribute:D:Record.A~}">} data-b="{~PRSP-Attribute:D:Record.B~}">{~D:Record.C~}</a>' ],
						// Without an end, pict writes it and all that follows as it is.
						[ '{<b title="{~D:Record.A~}">x</b>', '{<b title="{~D:Record.A~}">x</b>' ],
						// Without a name behind it, {~ begins no tag.
						[ '<a title="{~">{~D:Record.A~}</a> <a title="{~ {~D:Record.B~}">', '<a title="{~">{~D:Record.A~}</a> <a title="{~ {~PRSP-Attribute:D:Record.B~}">' ],
						[ '<a title="{~PRSP-Text:D:Record.A~}{~PRSP-Attribute:D:Record.B~}">', '<a title="{~PRSP-Text:D:Record.A~}{~PRSP-Attribute:D:Record.B~}">' ],
						[ '<a title="{~D:Record.A:\'"~}" x="{~D:Record.B~}">', '<a title="{~PRSP-Attribute:D:Record.A:\'"~}" x="{~PRSP-Attribute:D:Record.B~}">' ],
						[ '<a title="{~D:Record.A:~"b~}" x="{~D:Record.B~}">', '<a title="{~PRSP-Attribute:D:Record.A:~"b~}" x="{~PRSP-Attribute:D:Record.B~}">' ],
						[ '<a title="{~D:Record.A:{"b}~}" x="{~D:Record.B~}">', '<a title="{~PRSP-Attribute:D:Record.A:{"b}~}" x="{~PRSP-Attribute:D:Record.B~}">' ],
						[ '<a title="{a} {~D:Record.A~}">', '<a title="{a} {~PRSP-Attribute:D:Record.A~}">' ],
						[ '<a title="{~D:Record.A:}"~} {~D:Record.B~}">', '<a title="{~PRSP-Attribute:D:Record.A:}"~} {~PRSP-Attribute:D:Record.B~}">' ],
						[ '<A DATA-X=\'{"a":1}\' TITLE="{~D:Record.A~}">', '<A DATA-X=\'{"a":1}\' TITLE="{~PRSP-Attribute:D:Record.A~}">' ],
						[ '<a data-x=\'{"a": [1]}\' title="{~D:Record.A~}">', '<a data-x=\'{"a": [1]}\' title="{~PRSP-Attribute:D:Record.A~}">' ],
						[ '', '' ], [ null, null ], [ undefined, undefined ], [ 5, 5 ],
					])
				{
					Expect(attributeTextTemplate(tmpPict, tmpTemplate)).to.equal(tmpExpected);
					Expect(attributeTextTemplate(tmpPict, tmpExpected)).to.equal(tmpExpected, 'A second time changes nothing.');
				}
				Expect(tmpPict.parseTemplate('{~PRSP-Attribute:D:Record.A~}', { A: '<i a="b" c=\'d\'> R&D &amp;' })).to.equal('&#60;i a=&#34;b&#34; c=&#39;d&#39;&#62; R&D &amp;');
				// {[...]} gives the same as before, unless that would end the attribute.
				const tmpRecord = { Text: 'R&D {~D:Record.Number~}', Number: 5, Nothing: null, Quote: 'a" b="{~D:Record.Text~}' };
				for (const tmpName of [ 'Record.Text', ' Record.Text ', 'Record.Number', 'Record.Nothing', 'Record.None' ])
				{
					const tmpTemplate = `<a title="{[${ tmpName }]}">`;
					Expect(tmpPict.parseTemplate(attributeTextTemplate(tmpPict, tmpTemplate), tmpRecord)).to.equal(tmpPict.parseTemplate(tmpTemplate, tmpRecord), tmpName);
				}
				Expect(tmpPict.parseTemplate(attributeTextTemplate(tmpPict, '<a title="{[Record.Quote]}">'), tmpRecord)).to.equal('<a title="a&#34; b=&#34;R&D {~D:Record.Number~}">');
			});

		test(
			'a template that a tag calls finds the same records in the context, also inside of one of these tags',
			async () =>
			{
				const tmpRecord = { Name: 'Shelf', Whole: '{~T:Whole~}', Groups: [ { Name: 'Fiction', Entries: [ { Name: 'one' }, { Name: 'two' } ] }, { Name: 'Poems', Entries: [ { Name: 'three' } ] } ] };
				for (const tmpEscaped of [ false, true ])
				{
					const tmpPict = new libPict({ RecordSetEscapeText: tmpEscaped });
					addRecordTextTags(tmpPict);
					tmpPict.MetaTemplate.addPatternBoth('{~OwnState:', '~}', (pHash, pData, pContextArray, pScope, pState) => pState?.Name, (pHash, pData, fCallback, pContextArray, pScope, pState) => fCallback(null, pState?.Name));
					tmpPict.TemplateProvider.addTemplate('Whole', '{~TS:Group:Record.Groups~}');
					tmpPict.TemplateProvider.addTemplate('Group', '{~TS:Entry:Record.Entries~}');
					tmpPict.TemplateProvider.addTemplate('Entry', `{~D:Scope.Name~} {~OwnState:~} {~D:Record.Name~}${ [ 0, 1, 2, 3, 4, 5, 6 ].map((pIndex) => ` {~D:Context[${ pIndex }].Name~}`).join('') }, `);
					const REST = [ [ { Name: 'Page' } ], { Name: 'SCOPE' }, { Name: 'STATE' } ];
					const fWrite = (pTemplate) => tmpPict.parseTemplate(pTemplate, tmpRecord, null, ...REST);
					const fWriteLater = (pTemplate) => new Promise((fResolve) => tmpPict.parseTemplate(pTemplate, tmpRecord, (pError, pText) => fResolve(pText), ...REST));
					for (const [ tmpTag, tmpPlain ] of [ [ 'T:Whole', '{~T:Whole~}' ], [ 'TS:Group:Record.Groups', '{~TS:Group:Record.Groups~}' ], [ '[Record.Whole]', '{[Record.Whole]}' ] ])
					{
						Expect(fWrite(tmpPlain)).to.include('Fiction').and.to.include('Poems').and.to.include('SCOPE STATE');
						for (const tmpName of [ 'PRSP-Text', 'PRSP-Attribute', 'PRSP-ScriptArgument', 'PRSP-Comment', 'RecordText', 'RecordScriptText', 'RecordScriptArgument' ])
						{
							for (const tmpText of [ fWrite(`{~${ tmpName }:${ tmpTag }~}`), await fWriteLater(`{~${ tmpName }:${ tmpTag }~}`) ])
							{
								Expect(tmpText.replace(/^'|'$/g, '')).to.equal(fWrite(tmpPlain), `${ tmpName }:${ tmpTag }`);
							}
						}
					}
				}
			});

		test(
			'the context for such a template loses its last record only when that is the one of the tag',
			() =>
			{
				/** @type {any} */
				const tmpTags = {};
				/** @type {Array<any>} */
				const tmpContexts = [];
				// Older versions of pict hand over other contexts, or none.
				const tmpPict = { settings: {}, MetaTemplate: { addPatternBoth: (pStart, pEnd, fParse) => { tmpTags[pStart] = fParse; } }, parseTemplate: (pTemplate, pData, fCallback, pContextArray) => { tmpContexts.push(pContextArray); return ''; } };
				addRecordTextTags(tmpPict);
				const RECORD = {};
				const OTHER = {};
				for (const [ tmpContext, tmpExpected ] of [ [ [ OTHER, RECORD ], [ OTHER ] ], [ [ RECORD ], [] ], [ [ RECORD, OTHER ], [ RECORD, OTHER ] ], [ [ OTHER ], [ OTHER ] ], [ [], [] ], [ undefined, undefined ] ])
				{
					tmpContexts.length = 0;
					tmpTags['{~PRSP-Text:']('T:Whole', RECORD, tmpContext);
					Expect(tmpContexts.length).to.equal(1);
					Expect(tmpContexts[0]?.length).to.equal(tmpExpected?.length);
					Expect((tmpExpected || []).every((pEntry, pIndex) => pEntry === tmpContexts[0][pIndex])).to.equal(true);
				}
			});

		test(
			'a copy with other texts is a copy of everything, also of an object that has itself in it',
			() =>
			{
				const tmpDate = new Date(0);
				const tmpValue = { Name: 'a', Rows: [ 'b', 5, null, undefined, tmpDate ] };
				tmpValue.Self = tmpValue;
				tmpValue.Rows.push(tmpValue.Rows);
				const tmpCopy = mapTexts(tmpValue, (pText) => pText.toUpperCase(), (pName) => `${ pName }2`);
				Expect(Object.keys(tmpCopy)).to.deep.equal([ 'Name2', 'Rows2', 'Self2' ]);
				Expect([ tmpCopy.Name2, tmpCopy.Rows2.slice(0, 5) ]).to.deep.equal([ 'A', [ 'B', 5, null, undefined, tmpDate ] ]);
				Expect([ tmpCopy.Self2 === tmpCopy, tmpCopy.Rows2[5] === tmpCopy.Rows2, tmpValue.Name, tmpValue.Rows[0] ]).to.deep.equal([ true, true, 'a', 'b' ]);
				const tmpHoles = mapTexts([ , 'a', , ], (pText) => pText.toUpperCase());
				Expect([ tmpHoles.length, Object.keys(tmpHoles), tmpHoles[1] ]).to.deep.equal([ 3, [ '1' ], 'A' ]);
				// A link can have a field with this name. It is one of the copy, and not what the copy inherits from.
				const tmpNamed = mapTexts(JSON.parse('{"a":{"__proto__":{"b":"c"}}}'), (pText) => pText).a;
				Expect([ Object.keys(tmpNamed), tmpNamed.b, Object.getPrototypeOf(tmpNamed) === Object.prototype ]).to.deep.equal([ [ '__proto__' ], undefined, true ]);
			});

		test(
			'every text in a value is found, with the names of its fields',
			() =>
			{
				Expect(textsOf({ One: [ 'a', 5, { Two: 'b' } ] })).to.include.members([ 'One', 'a', 'Two', 'b' ]);
				Expect(textsOf('a')).to.include('a');
				Expect(textsOf(undefined).filter(Boolean)).to.deep.equal([]);
				// Each of the two alone.
				Expect(textsOf({ One: [ 'a', 5, { Two: 'b' } ] }, 'text')).to.deep.equal([ 'a', 'b' ]);
				Expect(textsOf({ One: [ 'a', 5, { Two: 'b' } ] }, 'name')).to.include.members([ 'One', 'Two' ]).and.to.not.include.members([ 'a' ]).and.to.not.include.members([ 'b' ]);
				/** @type {Record<string, any>} */
				const tmpCircle = { Name: 'a' };
				tmpCircle.Self = tmpCircle;
				Expect(textsOf(tmpCircle)).to.include('a');
				Expect(textsOf({ Name: 'a', Big: BigInt(5) })).to.include('a');
			});
	}
);

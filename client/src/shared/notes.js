// Messages the server writes into records. They are stored in English and shown in the reader's language.
const N = [
  [/^Fewer than (\d+) bidders$/, 'ተጫራቾች ከ$1 በታች ስለሆኑ አልተሸጠም'], [/^No bids$/, 'የቀረበ ዋጋ የለም'], [/^Did not pay in time$/, 'በጊዜው አልተከፈለም'], [/^Winner did not pay in time$/, 'አሸናፊው በጊዜው አልከፈለም'],
  [/^Winner did not pay in time\. Offered to the second highest bidder\.$/, 'አሸናፊው በጊዜው አልከፈለም። ለሁለተኛው ከፍተኛ ተጫራች ቀርቧል።'], [/^Paid but not collected in time$/, 'ተከፍሎ በጊዜው አልተወሰደም'], [/^Goods not collected in time$/, 'ዕቃው በጊዜው አልተወሰደም'],
  [/^Result not approved(?: by the branch manager)?: (.*)$/, 'ውጤቱ አልጸደቀም፦ $1'], [/^Not approved by the branch manager$/, 'በቅርንጫፍ ሥራ አስኪያጁ አልጸደቀም'], [/^Released to the importer after customs clearance$/, 'አስመጪው የጉምሩክ ሥነ ሥርዓት ስለፈጸመ ዕቃው ተለቆለታል'], [/^released to the importer$/, 'ለአስመጪው ተለቅቋል'],
  [/^The branch did not find the reported payment$/, 'ቅርንጫፉ የተላከውን ክፍያ አላገኘም'], [/^The sale closed before the branch checked this registration$/, 'ቅርንጫፉ ምዝገባውን ሳያረጋግጥ ጨረታው ተዘግቷል'], [/^The sale was cancelled$/, 'ጨረታው ተሰርዟል'], [/^Payment or cheque not verified$/, 'ክፍያው ወይም ሲፒኦው አልተረጋገጠም'],
  [/^notice withdrawn$/, 'ማስታወቂያው ተነስቷል'], [/^10 working days passed$/, '10 የሥራ ቀናት አልፈዋል'], [/^Not paid and collected within 10 working days$/, 'በ10 የሥራ ቀናት ውስጥ ተከፍሎ አልተወሰደም'],
  [/^Pay the full balance to the branch bank account shown on the lot, then enter the receipt number on the lot page\. Bring the receipt and your ID to the branch to collect the goods\.$/, 'ቀሪውን ገንዘብ በሙሉ በዕጣው ገጽ በተመለከተው የቅርንጫፉ ሂሳብ ይክፈሉ። ከዚያ የደረሰኝ ቁጥሩን በዕጣው ገጽ ላይ ያስገቡ። ዕቃውን ለመረከብ ደረሰኙንና መታወቂያዎን ይዘው ወደ ቅርንጫፉ ይምጡ።'],
];
export function noteText(s, lang) { if (lang !== 'am' || !s) return s || ''; for (const [re, am] of N) if (re.test(s)) return s.replace(re, am); return s; }

// 給付金の一覧（/guides/japan-benefits-2026/）の「あなたはどれ？」と、計算機のあとの「次にできること」の文。build.js が JB[lang].pick に入れて、JB と同じ照合（脚注・hi と ar の文字）にかける。
// 答えは、そのページの出典 [n] にあることだけを書く。リンク先は build.js の jbPick（順番は IDS と同じ）
const IDS = ['work', 'kids', 'exempt', 'pension', 'city'];
// h: 見出し、items: [だれ, 短い答え]、l: リンクの文（行き先ごと）、stepH / steps: 次にできること（行き先ごとに [題, 何がわかるか]）
module.exports = {
  IDS,
  ja: {
    h: 'あなたはどれ？',
    items: [
      ['働いている', '2026年の給与の年収が56万円超〜480万円なら、就業者負担軽減支援金の対象になりえます。1人あたり年最大2万7,000円で、最初の支給は2027年秋以降の予定です。税と社会保険料の合計が1万円を超えることも条件で、会社員や公務員に扶養されている配偶者（第3号被保険者）は受け取れません。[46][50][51]'],
      ['16歳未満の子どもがいる', '支援金を受け取る親に、扶養している子ども1人につき年5,000円が加わります（2027年度）。児童手当を受けていても受け取れます。子ども1人2万円の子育て応援手当は、2026年3月末までの支給で、国の窓口は終わりました。[46][50][16]国民年金の第1号被保険者（自営業の人など）は、子どもが1歳になるまでの国民年金保険料の免除も、届出をすれば受けられます。[52]'],
      ['住民税非課税世帯', '国が非課税世帯に新しく配る現金給付は、2027年のものも確認できていません。いまあるのは市区町村ごとの給付で、金額も期限も違います。[20][46][19]'],
      ['年金を受け取っている', '就業者負担軽減支援金には、前の年に働いて得た収入が必要です。年金をまだ受け取らずに働いている人や、少額の年金を受け取りながら働いている人は、条件をすべて満たせば受け取れます。税と社会保険料の合計から年金の額を引いた額が、1万円を超えることが必要です。[50][51]'],
      ['自分の市の給付を知りたい', '給付の対象、金額、期限は市区町村が決めます。住んでいる市区町村の公式サイトか広報で確かめてください。[19]'],
    ],
    l: { table: '年収別の早見表で自分の額を見る', calc: 'わが家の人数で計算する', lowincome: '非課税世帯への国の給付をくわしく', hikazei: '非課税世帯がいま使える支援と、確かめ方', faq: '公式のよくある質問を見る', groups: '年金を受け取りながら働く人の条件', city: '20の市の、いま申請できる給付と期限', local: 'ほかの市区町村の調べ方' },
    stepH: '次にできること',
    steps: {
      wrp: ['支援金の年収別早見表', '自分の年収だといくらか、だれが対象外か、申請がいるか'],
      h27: ['2027年の家計計算機', '年収と食費を入れて、支援金と食料品の減税の合計を出す'],
      cal: ['2027年のお金のカレンダー', '年金と児童手当の支給月、申告と口座登録の期限を月ごとに。スマホの予定表にも入れられます'],
      hikazei: ['住民税非課税世帯の給付金は2027年にある？', 'いま使える支援と、自分が非課税かの確かめ方'],
      city: ['20の市の給付金・補助', '札幌から熊本まで、いま申請できるものと期限'],
      jb: ['国の給付金・補助金の一覧', '電気・ガス代、ガソリン、所得税の減税など、いまあるものを全部'],
    },
  },
  en: {
    h: 'Which one are you?',
    items: [
      ['I work', 'If your 2026 salary was more than ¥560,000 and up to ¥4.8 million, you may qualify for the Worker Burden Relief Payment: up to ¥27,000 a year per person, first paid in autumn 2027 or later (planned). Taxes and social insurance premiums must also come to more than ¥10,000, and a spouse who is a dependant of a company employee or public servant (category 3 insured) cannot get it.[46][50][51]'],
      ['I have children under 16', 'A parent who gets the relief payment receives ¥5,000 a year more for each dependent child (fiscal 2027), even if the family gets child allowance. The ¥20,000-per-child allowance was paid up to the end of March 2026 and its national call centre has closed.[46][50][16] People in category 1 of the National Pension, such as the self-employed, can also have their pension premiums waived until the child turns 1, if they file a notice.[52]'],
      ['My household is exempt from resident tax', 'No new national cash payment for exempt households could be confirmed, for 2027 either. What exists now comes from municipalities, with different amounts and deadlines.[20][46][19]'],
      ['I get a pension', 'The Worker Burden Relief Payment requires income from work in the previous year. People who work and have not started their pension, or who work while getting a small pension, can receive it if they meet every condition. Their taxes and social insurance premiums, minus the pension, must come to more than ¥10,000.[50][51]'],
      ['I want to know about my own city', 'Each municipality decides who gets what, how much and until when. Check your municipality’s official website or newsletter.[19]'],
    ],
    l: { table: 'See your amount in the table by income', calc: 'Calculate for your household', lowincome: 'More on payments for exempt households', faq: 'Official FAQ (in Japanese)', groups: 'Conditions for pensioners who work', local: 'Payments from municipalities' },
    stepH: 'What you can do next',
    steps: {
      wrp: ['Relief payment: table by income', 'How much at your income, who is left out, and whether you must apply'],
      h27: ['2027 household calculator', 'Enter income and food spending to add up the payment and the food tax cut'],
      hh: ['Household basic income calculator', 'What a monthly basic income would change for your household'],
      jb: ['All national benefits and subsidies', 'Power and gas, petrol, income tax and more: everything that exists now'],
    },
  },
  zh: {
    h: '你属于哪一种？',
    items: [
      ['在工作', '2026年工资年收入超过56万、不超过480万日元的人，可能符合就业者负担减轻支援金的条件：每人每年最多2万7,000日元，首次发放预定在2027年秋季以后。税和社会保险费合计还须超过1万日元；由公司职员或公务员扶养的配偶（第3号被保险者）不能领取。[46][50][51]'],
      ['有未满16岁的孩子', '领取支援金的父母，每扶养一名孩子每年另加5,000日元（2027财年），领取儿童津贴也不影响。每个孩子2万日元的育儿支援津贴已于2026年3月底前发放，国家呼叫中心已关闭。[46][50][16]国民年金第1号被保险人（自营业者等）申报后，还可免缴国民年金保险费，直到孩子满1岁。[52]'],
      ['免征居民税的家庭', '未能确认国家向免税家庭新发放的现金给付，2027年的也没有。现有的是各市区町村的给付，金额和期限各不相同。[20][46][19]'],
      ['领取养老金', '就业者负担减轻支援金要求上一年有工作收入。尚未领取养老金而在工作的人，或领取少量养老金同时工作的人，满足全部条件即可领取。税和社会保险费合计减去养老金后须超过1万日元。[50][51]'],
      ['想了解自己所在城市的给付', '对象、金额和期限由各市区町村决定，请查看所住市区町村的官方网站或公告。[19]'],
    ],
    l: { table: '在年收入对照表中查看金额', calc: '按我家人数计算', lowincome: '面向免税家庭的国家给付', faq: '官方常见问题（日语）', groups: '边工作边领养老金者的条件', local: '市区町村的给付' },
    stepH: '接下来可以做什么',
    steps: {
      wrp: ['支援金：年收入对照表', '你的年收入能领多少、谁不能领、是否需要申请'],
      hh: ['我家基本收入计算器', '如果每月发放基本收入，你家的收支会怎样变化'],
      jb: ['国家给付与补贴一览', '电费燃气费、汽油、所得税减税等，现有的全部项目'],
    },
  },
  hi: {
    h: 'आप किसमें आते हैं?',
    items: [
      ['मैं काम करता/करती हूँ', 'अगर 2026 का वेतन 560,000 येन से ज़्यादा और 4.8 मिलियन येन तक था, तो आप वर्कर बर्डन रिलीफ़ पेमेंट के हक़दार हो सकते हैं: हर व्यक्ति को सालाना अधिकतम 27,000 येन, पहला भुगतान शरद 2027 या उसके बाद (योजना)। टैक्स और सामाजिक बीमा मिलाकर 10,000 येन से ज़्यादा होना भी ज़रूरी है, और कंपनी कर्मचारी या सरकारी कर्मचारी पर आश्रित जीवनसाथी (श्रेणी 3) को यह नहीं मिलता।[46][50][51]'],
      ['मेरे 16 साल से छोटे बच्चे हैं', 'राहत भुगतान पाने वाले माता-पिता को हर आश्रित बच्चे पर सालाना 5,000 येन और मिलते हैं (वित्त वर्ष 2027), बाल भत्ता मिलने पर भी। हर बच्चे पर 20,000 येन वाला भत्ता मार्च 2026 के अंत तक दिया गया और उसका राष्ट्रीय कॉल सेंटर बंद हो चुका है।[46][50][16] राष्ट्रीय पेंशन की श्रेणी 1 वाले, जैसे स्वरोज़गार लोग, सूचना देने पर बच्चे के 1 साल का होने तक पेंशन प्रीमियम से भी छूट पा सकते हैं।[52]'],
      ['मेरा परिवार निवासी कर से मुक्त है', 'करमुक्त परिवारों के लिए किसी नए राष्ट्रीय नकद भुगतान की पुष्टि नहीं हो सकी, 2027 के लिए भी नहीं। अभी जो है वह नगरपालिकाओं से मिलता है, और रक़म व समय-सीमा अलग-अलग हैं।[20][46][19]'],
      ['मुझे पेंशन मिलती है', 'वर्कर बर्डन रिलीफ़ पेमेंट के लिए पिछले साल काम से आय होना ज़रूरी है। जो काम करते हैं और अभी पेंशन नहीं लेते, या थोड़ी पेंशन के साथ काम करते हैं, उन्हें सारी शर्तें पूरी होने पर यह मिल सकता है। टैक्स और सामाजिक बीमा का जोड़, पेंशन घटाकर, 10,000 येन से ज़्यादा होना चाहिए।[50][51]'],
      ['मुझे अपने शहर के बारे में जानना है', 'किसे, कितना और कब तक मिलेगा, यह हर नगरपालिका तय करती है। अपनी नगरपालिका की आधिकारिक वेबसाइट या पत्रिका देखें।[19]'],
    ],
    l: { table: 'आय की तालिका में अपनी रक़म देखें', calc: 'अपने परिवार के लिए हिसाब लगाएँ', lowincome: 'करमुक्त परिवारों के भुगतान पर और जानकारी', faq: 'आधिकारिक सवाल-जवाब (जापानी में)', groups: 'काम करने वाले पेंशनभोगियों की शर्तें', local: 'नगरपालिकाओं के भुगतान' },
    stepH: 'अब आप क्या कर सकते हैं',
    steps: {
      wrp: ['राहत भुगतान: आय के हिसाब से तालिका', 'आपकी आय पर कितना, किसे नहीं मिलेगा, और आवेदन करना है या नहीं'],
      hh: ['परिवार का बेसिक इनकम कैलकुलेटर', 'हर महीने बेसिक इनकम मिले तो आपके परिवार में क्या बदलेगा'],
      jb: ['सभी राष्ट्रीय भुगतान और सब्सिडी', 'बिजली-गैस, पेट्रोल, आयकर वग़ैरह: अभी जो कुछ लागू है'],
    },
  },
  es: {
    h: '¿Cuál es tu caso?',
    items: [
      ['Trabajo', 'Si tu salario de 2026 fue de más de 560.000 y hasta 4,8 millones de yenes, puedes tener derecho al pago de alivio de cargas para trabajadores: hasta 27.000 yenes al año por persona, con el primer pago previsto a partir del otoño de 2027. Los impuestos y cotizaciones deben sumar además más de 10.000 yenes, y no lo recibe el cónyuge a cargo de un asalariado o funcionario (categoría 3).[46][50][51]'],
      ['Tengo hijos menores de 16 años', 'Quien recibe el pago de alivio cobra 5.000 yenes más al año por cada hijo a cargo (año fiscal 2027), aunque ya reciba la prestación por hijos. La ayuda de 20.000 yenes por hijo se pagó hasta finales de marzo de 2026 y su teléfono estatal ya cerró.[46][50][16] Los asegurados de la categoría 1 de la Pensión Nacional, como los autónomos, también pueden quedar exentos de sus cotizaciones hasta que el niño cumpla 1 año, si lo comunican.[52]'],
      ['Mi hogar está exento del impuesto de residentes', 'No se ha podido confirmar ningún pago estatal nuevo en efectivo para hogares exentos, tampoco para 2027. Lo que existe ahora lo dan los municipios, con importes y plazos distintos.[20][46][19]'],
      ['Cobro una pensión', 'El pago de alivio exige ingresos del trabajo en el año anterior. Quien trabaja y aún no cobra pensión, o trabaja y cobra una pensión pequeña, puede recibirlo si cumple todas las condiciones. Sus impuestos y cotizaciones, restada la pensión, deben superar los 10.000 yenes.[50][51]'],
      ['Quiero saber qué hay en mi ciudad', 'Cada municipio decide quién recibe qué, cuánto y hasta cuándo. Consulta la web oficial o el boletín de tu municipio.[19]'],
    ],
    l: { table: 'Ver tu importe en la tabla por ingresos', calc: 'Calcular para tu hogar', lowincome: 'Más sobre los hogares exentos', faq: 'Preguntas frecuentes oficiales (en japonés)', groups: 'Condiciones para pensionistas que trabajan', local: 'Pagos de los municipios' },
    stepH: 'Qué puedes hacer ahora',
    steps: {
      wrp: ['Pago de alivio: tabla por ingresos', 'Cuánto con tus ingresos, quién queda fuera y si hay que solicitarlo'],
      hh: ['Calculadora de renta básica para tu hogar', 'Qué cambiaría en tu hogar con una renta básica mensual'],
      jb: ['Todas las ayudas y subsidios del Estado', 'Luz y gas, gasolina, impuesto sobre la renta: todo lo que existe ahora'],
    },
  },
  de: {
    h: 'Was trifft auf Sie zu?',
    items: [
      ['Ich arbeite', 'Lag Ihr Gehalt 2026 über 560.000 und bei höchstens 4,8 Millionen Yen, kommt die Entlastungszahlung für Erwerbstätige infrage: bis zu 27.000 Yen pro Person und Jahr, erste Zahlung ab Herbst 2027 geplant. Steuern und Sozialabgaben müssen zusammen außerdem über 10.000 Yen liegen. Ehepartner, die von Angestellten oder Beamten mitversichert sind (Kategorie 3), bekommen sie nicht.[46][50][51]'],
      ['Ich habe Kinder unter 16', 'Wer die Entlastungszahlung bekommt, erhält für jedes unterhaltene Kind 5.000 Yen mehr im Jahr (Fiskaljahr 2027), auch neben dem Kindergeld. Die 20.000 Yen pro Kind wurden bis Ende März 2026 ausgezahlt, das staatliche Callcenter dafür ist geschlossen.[46][50][16] Versicherte der Kategorie 1 der Nationalen Rente, etwa Selbstständige, können sich außerdem bis zum ersten Geburtstag des Kindes von den Rentenbeiträgen befreien lassen, wenn sie das melden.[52]'],
      ['Mein Haushalt ist von der Einwohnersteuer befreit', 'Eine neue staatliche Geldzahlung für befreite Haushalte ließ sich nicht bestätigen, auch nicht für 2027. Was es jetzt gibt, kommt von den Gemeinden, mit unterschiedlichen Beträgen und Fristen.[20][46][19]'],
      ['Ich beziehe Rente', 'Die Entlastungszahlung setzt Arbeitseinkommen im Vorjahr voraus. Wer arbeitet und noch keine Rente bezieht oder neben einer kleinen Rente arbeitet, kann sie bekommen, wenn alle Bedingungen erfüllt sind. Steuern und Sozialabgaben müssen nach Abzug der Rente über 10.000 Yen liegen.[50][51]'],
      ['Ich suche Leistungen meiner Stadt', 'Jede Gemeinde entscheidet, wer was bekommt, wie viel und bis wann. Prüfen Sie die offizielle Website oder das Amtsblatt Ihrer Gemeinde.[19]'],
    ],
    l: { table: 'Ihren Betrag in der Einkommenstabelle ansehen', calc: 'Für Ihren Haushalt rechnen', lowincome: 'Mehr zu befreiten Haushalten', faq: 'Offizielle häufige Fragen (Japanisch)', groups: 'Bedingungen für arbeitende Rentner', local: 'Zahlungen der Gemeinden' },
    stepH: 'Was Sie jetzt tun können',
    steps: {
      wrp: ['Entlastungszahlung: Tabelle nach Einkommen', 'Wie viel bei Ihrem Einkommen, wer leer ausgeht und ob ein Antrag nötig ist'],
      hh: ['Grundeinkommen-Rechner für den Haushalt', 'Was ein monatliches Grundeinkommen in Ihrem Haushalt ändern würde'],
      jb: ['Alle staatlichen Leistungen und Zuschüsse', 'Strom und Gas, Benzin, Einkommensteuer: alles, was es jetzt gibt'],
    },
  },
  ar: {
    h: 'أيّ حالة تنطبق عليك؟',
    items: [
      ['أعمل', 'إذا كان راتبك في 2026 أكثر من 560,000 ين وحتى 4.8 ملايين ين، فقد تستحق دفعة تخفيف العبء عن العاملين: حتى 27,000 ين سنويًا للفرد، والدفعة الأولى مقررة في خريف 2027 أو بعده. ويجب أيضًا أن يتجاوز مجموع الضرائب والاشتراكات الاجتماعية 10,000 ين، ولا يحصل عليها الزوج أو الزوجة المُعال من موظف شركة أو موظف حكومي (الفئة 3).[46][50][51]'],
      ['لديّ أطفال دون 16 عامًا', 'من يحصل على دفعة التخفيف ينال 5,000 ين إضافية سنويًا عن كل طفل يعوله (السنة المالية 2027)، حتى مع تلقي بدل الأطفال. أما بدل الـ20,000 ين لكل طفل فصُرف حتى نهاية مارس 2026 وأُغلق مركز الاتصال الحكومي الخاص به.[46][50][16] ويمكن للمؤمَّن عليهم من الفئة 1 في المعاش الوطني، كالعاملين لحسابهم، الإعفاء من اشتراكات المعاش حتى يبلغ الطفل سنة، إذا قدّموا إخطارًا.[52]'],
      ['أسرتي معفاة من ضريبة السكان', 'لم نتمكن من تأكيد أي دفعة نقدية حكومية جديدة للأسر المعفاة، ولا لعام 2027. والموجود الآن تقدمه البلديات، وتختلف المبالغ والمواعيد.[20][46][19]'],
      ['أتقاضى معاشًا', 'تشترط دفعة تخفيف العبء وجود دخل من العمل في السنة السابقة. ومن يعمل ولم يبدأ معاشه بعد، أو يعمل ويتقاضى معاشًا صغيرًا، يمكنه الحصول عليها إذا استوفى كل الشروط. ويجب أن يتجاوز مجموع ضرائبه واشتراكاته بعد طرح المعاش 10,000 ين.[50][51]'],
      ['أريد معرفة ما تقدمه مدينتي', 'تقرر كل بلدية من يحصل على ماذا وكم وحتى متى. راجع الموقع الرسمي لبلديتك أو نشرتها.[19]'],
    ],
    l: { table: 'اعرف مبلغك من الجدول حسب الدخل', calc: 'احسب لأسرتك', lowincome: 'المزيد عن الأسر المعفاة', faq: 'الأسئلة الشائعة الرسمية (باليابانية)', groups: 'شروط المتقاعدين العاملين', local: 'مدفوعات البلديات' },
    stepH: 'ما يمكنك فعله الآن',
    steps: {
      wrp: ['دفعة التخفيف: جدول حسب الدخل', 'كم تبلغ عند دخلك، ومن لا يستحقها، وهل يلزم تقديم طلب'],
      hh: ['حاسبة الدخل الأساسي لأسرتك', 'ماذا سيتغير في أسرتك مع دخل أساسي شهري'],
      jb: ['كل الإعانات والدعم الحكومي', 'الكهرباء والغاز والبنزين وضريبة الدخل: كل ما هو قائم الآن'],
    },
  },
};

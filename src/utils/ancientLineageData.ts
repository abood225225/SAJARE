/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface LineageChainNode {
  id: string;
  name: string;
  title?: string;
  honorific?: string;
  era?: string;
  note?: string;
  branchTo?: string; // e.g. Side branches as seen in Photo 1 (Imam Ali, Umar, Uthman, Abu Bakr)
}

/**
 * Historical Lineage Chain of the Kariyan Mashayekh & Siddiqi Family
 * Transcribed from the original manuscript pages (Pages 2, 3 & 4 of "نسب‌نامه مشایخ کاریان")
 * Starting from Prophet Adam (PBUH) -> Prophet Noah (PBUH) -> Prophet Abraham (PBUH)
 * -> Prophet Ishmael (PBUH) -> Adnan -> Quraysh -> Abu Bakr al-Siddiq (RA) -> Mashayekh of Kariyan.
 */
export const ANCIENT_LINEAGE_CHAIN: LineageChainNode[] = [
  // Column 1: From Adam (PBUH) to Enoch/Idris (PBUH)
  { id: 'anc_1', name: 'حضرت آدم', title: 'علیه‌السلام', honorific: 'صفوة‌الله و ابوالبشر', era: 'هبوط' },
  { id: 'anc_2', name: 'شیث', title: 'علیه‌السلام', honorific: 'هبة‌الله' },
  { id: 'anc_3', name: 'انوش', title: '', honorific: '' },
  { id: 'anc_4', name: 'قینان', title: '', honorific: '' },
  { id: 'anc_5', name: 'مهلائیل', title: '', honorific: '' },
  { id: 'anc_6', name: 'یرد', title: '', honorific: '' },
  { id: 'anc_7', name: 'خنوخ (حضرت ادریس)', title: 'علیه‌السلام', honorific: 'نبی‌الله' },

  // Column 2: From Methuselah to Eber/Hud (PBUH)
  { id: 'anc_8', name: 'متوشلح', title: '', honorific: '' },
  { id: 'anc_9', name: 'لمک', title: '', honorific: '' },
  { id: 'anc_10', name: 'حضرت نوح', title: 'علیه‌السلام', honorific: 'شیخ‌الانبیاء و نجی‌الله', era: 'طوفان بزرگ' },
  { id: 'anc_11', name: 'سام', title: '', honorific: 'نیای سامیان' },
  { id: 'anc_12', name: 'ارفخشد', title: '', honorific: '' },
  { id: 'anc_13', name: 'قینان دوم', title: '', honorific: '' },
  { id: 'anc_14', name: 'شالخ', title: '', honorific: '' },
  { id: 'anc_15', name: 'عابر (حضرت هود)', title: 'علیه‌السلام', honorific: 'نبی‌الله' },

  // Column 3: From Peleg to Prophet Abraham and Ishmael (PBUT)
  { id: 'anc_16', name: 'فالغ', title: '', honorific: '' },
  { id: 'anc_17', name: 'ارغوا', title: '', honorific: '' },
  { id: 'anc_18', name: 'فاروخ', title: '', honorific: '' },
  { id: 'anc_19', name: 'اشروغ', title: '', honorific: '' },
  { id: 'anc_20', name: 'ناخور', title: '', honorific: '' },
  { id: 'anc_21', name: 'تارخ', title: '', honorific: 'آزر' },
  { id: 'anc_22', name: 'حضرت ابراهیم', title: 'علیه‌السلام', honorific: 'خلیل‌الله و ابوالانبیاء', era: 'بنای کعبه' },
  { id: 'anc_23', name: 'حضرت اسماعیل', title: 'علیه‌السلام', honorific: 'ذبیح‌الله و جد عرب مستعربه' },

  // Column 4: From Kedar to Adnan and Ma'ad
  { id: 'anc_24', name: 'قیدار', title: '', honorific: '' },
  { id: 'anc_25', name: 'حمل', title: '', honorific: '' },
  { id: 'anc_26', name: 'نبت', title: '', honorific: '' },
  { id: 'anc_27', name: 'هیشع', title: '', honorific: '' },
  { id: 'anc_28', name: 'اود', title: '', honorific: '' },
  { id: 'anc_29', name: 'ادی', title: '', honorific: '' },
  { id: 'anc_30', name: 'عدنان', title: '', honorific: 'جد اعلای عدنانیان', era: 'عرب عدنانی' },
  { id: 'anc_31', name: 'معد', title: '', honorific: '' },

  // Column 5: From Nizar to Fihr (Quraysh) & Ka'b
  { id: 'anc_32', name: 'نزار', title: '', honorific: '' },
  { id: 'anc_33', name: 'مضر', title: '', honorific: 'حمراء' },
  { id: 'anc_34', name: 'الیاس', title: '', honorific: '' },
  { id: 'anc_35', name: 'مدرکة', title: '', honorific: '' },
  { id: 'anc_36', name: 'خزیمه', title: '', honorific: '' },
  { id: 'anc_37', name: 'کنانه', title: '', honorific: '' },
  { id: 'anc_38', name: 'نضر', title: '', honorific: '' },
  { id: 'anc_39', name: 'مالک', title: '', honorific: '' },
  { id: 'anc_40', name: 'فهر (قریش)', title: '', honorific: 'جد قبیله شریف قریش' },
  { id: 'anc_41', name: 'غالب', title: '', honorific: '' },
  { id: 'anc_42', name: 'لؤی', title: '', honorific: '' },
  { id: 'anc_43', name: 'کعب', title: '', honorific: '' },
  { id: 'anc_44', name: 'مرّة', title: '', honorific: 'نقطه پیوند انساب صحابه' },

  // Column 6: Taym clan to Abu Bakr al-Siddiq (RA)
  { id: 'anc_45', name: 'تیم', title: '', honorific: 'بطن بنو تیم از قریش' },
  { id: 'anc_46', name: 'سعد', title: '', honorific: '' },
  { id: 'anc_47', name: 'کعب', title: '', honorific: '' },
  { id: 'anc_48', name: 'عمرو', title: '', honorific: '' },
  { id: 'anc_49', name: 'عامر', title: '', honorific: '' },
  { id: 'anc_50', name: 'ابوقحافه (عثمان)', title: 'رضی‌الله‌عنه', honorific: '' },
  { id: 'anc_51', name: 'حضرت ابوبکر صدیق', title: 'رضی‌الله‌عنه', honorific: 'یار غار و خلیفه اول رسول‌الله (ص)', era: 'مدینه منوره' },

  // Column 7: From Abu Bakr (RA) to Early Kariyan Mashayekh
  { id: 'anc_52', name: 'عبدالرحمن بن ابی‌بکر', title: 'رضی‌الله‌عنه', honorific: 'صحابی جلیل' },
  { id: 'anc_53', name: 'ابومحمد', title: '', honorific: '' },
  { id: 'anc_54', name: 'عبدالله', title: '', honorific: '' },
  { id: 'anc_55', name: 'قاسم', title: '', honorific: '' },
  { id: 'anc_56', name: 'محمد', title: '', honorific: '' },
  { id: 'anc_57', name: 'شیخ علی خلیفه', title: 'طاب ثراه', honorific: 'سرآمد مشایخ و مهاجرت به فارس', era: 'کاریان کهن' },
  { id: 'anc_58', name: 'شیخ حسن', title: 'طاب ثراه', honorific: 'عارف و فقیه کاریان' },
  { id: 'anc_59', name: 'شیخ قطب‌الدین', title: 'طاب ثراه', honorific: 'پیشوای مشایخ کاریان' },
  { id: 'anc_60', name: 'شیخ حمک', title: 'طاب ثراه', honorific: 'سرسلسله شاخه‌های مشایخ کاریان', era: 'خطه لارستان و فارس' },
];

/**
 * Famous historical companion branches branching from Murrah and Ka'b (as seen in Photo 1, page 3 & 4)
 */
export const HISTORICAL_COMPANION_BRANCHES = [
  {
    ancestor: 'مرّة بن کعب',
    branches: [
      { name: 'حضرت محمد مصطفی', title: 'صلی‌الله علیه و آله', chain: 'کلاب ◄ قصی ◄ عبدمناف ◄ هاشم ◄ عبدالمطلب ◄ عبدالله' },
      { name: 'حضرت علی بن ابی‌طالب', title: 'علیه‌السلام', chain: 'کلاب ◄ قصی ◄ عبدمناف ◄ هاشم ◄ عبدالمطلب ◄ ابوطالب' },
      { name: 'حضرت عثمان بن عفان', title: 'رضی‌الله‌عنه', chain: 'کلاب ◄ قصی ◄ عبدمناف ◄ عبدشمس ◄ امیه ◄ ابوالعاص ◄ عفان' },
      { name: 'حضرت ابوبکر صدیق', title: 'رضی‌الله‌عنه', chain: 'تیم ◄ سعد ◄ کعب ◄ عمرو ◄ عامر ◄ ابوقحافه عثمان' },
    ]
  },
  {
    ancestor: 'کعب بن لؤی',
    branches: [
      { name: 'حضرت عمر بن الخطاب', title: 'رضی‌الله‌عنه', chain: 'عدی ◄ رزاح ◄ قرط ◄ عبدالله ◄ ریاح ◄ عبدالعزی ◄ نفیل ◄ خطاب' },
    ]
  }
];

// Opt-in consent for using a person's answers in anonymous research statistics.
// Bump RESEARCH_CONSENT_VERSION whenever the wording below changes in meaning.
export const RESEARCH_CONSENT_VERSION = '1.0'

export const RESEARCH_CONSENT_COPY = {
  title: { en: 'Help mental health research (optional)', ar: 'ساهم في أبحاث الصحة النفسية (اختياري)' },
  body: {
    en: 'Allow Vwelfare Mental Health Center to use my answers in anonymous statistics and research on mental health in Arabic-speaking communities. My name, email and exact dates are never included. Saying no changes nothing about my results or my use of the platform.',
    ar: 'أسمح لمركز الرفاه لخدمات الصحة النفسية باستخدام إجاباتي في إحصاءات وأبحاث مجهولة الهوية عن الصحة النفسية في المجتمعات الناطقة بالعربية. لا يُضمَّن اسمي أو بريدي الإلكتروني أو التواريخ الدقيقة أبداً. الرفض لا يغيّر شيئاً في نتائجي أو في استخدامي للمنصة.',
  },
  withdrawNote: {
    en: 'You can withdraw at any time here. Answers are left out of every export made after you withdraw.',
    ar: 'يمكنك سحب موافقتك في أي وقت من هنا. ستُستبعد إجاباتك من كل تصدير يتم بعد سحب الموافقة.',
  },
  guestNote: {
    en: 'Because you are not signed in, this choice cannot be changed later.',
    ar: 'لأنك غير مسجّل الدخول، لا يمكن تغيير هذا الاختيار لاحقاً.',
  },
  optIn: { en: 'Yes, include my answers', ar: 'نعم، أدرج إجاباتي' },
  withdraw: { en: 'Withdraw my consent', ar: 'سحب موافقتي' },
  givenOn: { en: 'You agreed on', ar: 'وافقت بتاريخ' },
} as const

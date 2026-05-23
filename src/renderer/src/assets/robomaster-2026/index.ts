import fieldTopViewUrl from './rmuc-2026-field-top-view.jpeg'
import rulesPdfUrl from './rmuc-2026-rules-v1.3.0-20260209.pdf'

export const RMUC_2026_FIELD_SIZE = { w: 1285, h: 711 } as const

export const rmuc2026Assets = {
  fieldTopViewUrl,
  rulesPdfUrl,
  rulesTitle: 'RoboMaster 2026 机甲大师超级对抗赛比赛规则手册 V1.3.0（20260209）',
  sourceUrl:
    'https://bbs-web-static.robomaster.com/c85923a9d793448288b5071f88a289721770635192667/RoboMaster%202026%20%E6%9C%BA%E7%94%B2%E5%A4%A7%E5%B8%88%E8%B6%85%E7%BA%A7%E5%AF%B9%E6%8A%97%E8%B5%9B%E6%AF%94%E8%B5%9B%E8%A7%84%E5%88%99%E6%89%8B%E5%86%8CV1.3.0%EF%BC%8820260209%EF%BC%89.pdf',
} as const

export const rmuc2026Hp = {
  heroRemotePriorityLevel1: 150,
  infantryHpPriorityLevel1: 200,
  engineer: 250,
  sentryAuto: 400,
  base: 5000,
  outpost: 1500,
} as const

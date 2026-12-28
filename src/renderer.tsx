import { EXT_ID, getSdk } from './renderer/sdk'
import { BargainsView } from './renderer/BargainsView'
import { GoalsView } from './renderer/GoalsView'
import { GratitudeView } from './renderer/GratitudeView'
import { SettingsPanel } from './renderer/SettingsPanel'
import {
  BargainFindsTile,
  GratitudeTreeTile,
  ScriptureStudyTile,
  SharedStreaksTile,
  TempleGoalTile
} from './renderer/Tiles'

getSdk().register(EXT_ID, {
  tiles: {
    'temple-goal': TempleGoalTile,
    'scripture-study': ScriptureStudyTile,
    'shared-streaks': SharedStreaksTile,
    'gratitude-tree': GratitudeTreeTile,
    'bargain-finds': BargainFindsTile
  },
  pages: {
    goals: GoalsView,
    gratitude: GratitudeView,
    bargains: BargainsView
  },
  settings: SettingsPanel
})

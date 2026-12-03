import { type ReactElement } from 'react'
import { Text } from '@mantine/core'
import classes from './SectionNav.module.css'

/** Quiet group heading inside a section tab list (not a tab). */
export function SectionGroupLabel({ children }: { children: string }): ReactElement {
  return (
    <Text component="div" className={classes.groupLabel} role="presentation">
      {children}
    </Text>
  )
}

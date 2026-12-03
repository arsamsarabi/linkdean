import { type ReactElement } from 'react'
import { Stack, Text, Title } from '@mantine/core'
import classes from './SectionNav.module.css'

/** Page title + one job sentence for Admin and Config options. */
export function SectionPageHeader({ title, description }: { title: string; description: string }): ReactElement {
  return (
    <Stack gap={6} className={classes.header}>
      <Title order={2} className={classes.title}>
        {title}
      </Title>
      <Text className={classes.description}>{description}</Text>
    </Stack>
  )
}

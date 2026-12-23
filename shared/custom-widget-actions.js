export function hasCurrentCustomWidgetSuggestedActions(value) {
  return (
    Array.isArray(value) &&
    (value.length === 0 || value.length === 2) &&
    value.every((action) => {
      if (typeof action !== 'string' || action.length > 40) {
        return false
      }
      const wordCount = action.trim().split(/\s+/).length
      return wordCount >= 2 && wordCount <= 4
    }) &&
    new Set(value).size === value.length
  )
}

function addActions(value) {
  if (!value || typeof value !== 'object') {
    return value
  }

  const currentActions = value.actions

  return {
    ...value,
    actions: hasCurrentCustomWidgetSuggestedActions(currentActions)
      ? currentActions
      : [],
  }
}

export function migrateCustomWidgetSuggestedActions(result) {
  if (!result || typeof result !== 'object') {
    return result
  }

  if (result.display === 'feed' && Array.isArray(result.items)) {
    return {
      ...result,
      items: result.items.map(addActions),
    }
  }

  if (result.display === 'calendar' && Array.isArray(result.events)) {
    return {
      ...result,
      events: result.events.map(addActions),
    }
  }

  if (
    (result.display === 'numbers' || result.display === 'metrics') &&
    Array.isArray(result.groups)
  ) {
    const valueKey = result.display === 'numbers' ? 'values' : 'metrics'
    return {
      ...result,
      groups: result.groups.map((group) => {
        if (!group || typeof group !== 'object') {
          return group
        }
        const values = group[valueKey]
        return {
          ...group,
          [valueKey]: Array.isArray(values) ? values.map(addActions) : values,
        }
      }),
    }
  }

  return result
}

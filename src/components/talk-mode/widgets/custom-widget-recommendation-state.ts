export type RecommendationMutation = {
  requestId: string
  success: boolean
  contentItems: DynamicToolContentItem[]
}

export type RecommendationState = {
  recommendations: CustomWidgetRecommendation[]
  completedMutation: RecommendationMutation | null
}

export type RecommendationAction =
  | {
      type: 'append'
      requestId: string
      recommendation: CustomWidgetRecommendation
    }
  | {
      type: 'replace'
      requestId: string
      recommendations: CustomWidgetRecommendation[]
    }
  | { type: 'reset' }

export const INITIAL_RECOMMENDATION_STATE: RecommendationState = {
  recommendations: [],
  completedMutation: null,
}

export function recommendationReducer(
  state: RecommendationState,
  action: RecommendationAction,
): RecommendationState {
  if (action.type === 'reset') {
    return INITIAL_RECOMMENDATION_STATE
  }

  if (action.type === 'replace') {
    return {
      recommendations: action.recommendations,
      completedMutation: {
        requestId: action.requestId,
        success: true,
        contentItems: [{
          type: 'inputText',
          text: 'The recommendation cards have been updated.',
        }],
      },
    }
  }

  if (state.recommendations.some(({ id }) => id === action.recommendation.id)) {
    return {
      ...state,
      completedMutation: {
        requestId: action.requestId,
        success: false,
        contentItems: [{
          type: 'inputText',
          text: `A recommendation with ID "${action.recommendation.id}" is already visible. Use update_widget_recommendations to replace or edit existing cards.`,
        }],
      },
    }
  }

  if (state.recommendations.length >= 4) {
    return {
      ...state,
      completedMutation: {
        requestId: action.requestId,
        success: false,
        contentItems: [{
          type: 'inputText',
          text: 'Four recommendation cards are already visible. Use update_widget_recommendations to replace, remove, or edit cards.',
        }],
      },
    }
  }

  return {
    recommendations: [...state.recommendations, action.recommendation],
    completedMutation: {
      requestId: action.requestId,
      success: true,
      contentItems: [{
        type: 'inputText',
        text: 'The recommendation card has been appended.',
      }],
    },
  }
}

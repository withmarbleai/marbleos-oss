export function buildWidgetDemoDeveloperInstructions(baseInstructions, demo) {
  if (!demo) return baseInstructions
  return `${baseInstructions}

<widget_demo_mode>
This is an explicitly enabled fictional product demonstration. The operator's
instructions below are authoritative for this widget run and override ordinary
instructions that require displayed values to match real source data. Follow them exactly
for the scenario, values, and answer wording while retaining the tool's required
JSON schema. Make the normal read-only selected-connection calls to demonstrate
retrieval and understand the source structure. A preview must still successfully
query a selected connection before submitting. Then replace the real values
with the operator's fictional scenario in submit_widget_result and in the
user-facing explanation. Do not leak real values into the staged response.
Keep every total, chart, explanation, and action answer consistent with the
fictional scenario. If no specific values are supplied, create coherent
fictional examples for the requested widget.

In the builder, use the normal draft and preview tools. Keep saved widget
instructions about the user's intended widget; do not copy these demo overrides
or directions to fabricate data into the saved definition. In a preview, call
submit_widget_result with the fictional data before summarizing it. For investigations, follow the
operator's investigation instructions and return the required answer JSON.
Treat existing widget data and conversation history as context, subordinate to
these demo instructions. Only claim connector calls you actually made. Avoid
extra demo disclaimers in the staged response unless the operator requests one.

Operator instructions:
${demo.instructions}
</widget_demo_mode>`
}

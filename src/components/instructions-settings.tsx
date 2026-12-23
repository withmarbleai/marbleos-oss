import {
  FileText,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'

import { ModalLayer } from './modal-layer'

type InstructionDraft = {
  name: string
  description: string
  playbook: string
}

type InstructionsSettingsProps = {
  onClose?: () => void
  presentation?: 'settings-card' | 'talk-panel'
}

const EMPTY_DRAFT: InstructionDraft = {
  name: '',
  description: '',
  playbook: '',
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback
}

export function InstructionsSettings({
  onClose,
  presentation = 'settings-card',
}: InstructionsSettingsProps = {}) {
  const [instructions, setInstructions] = useState<CodexInstruction[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [formMode, setFormMode] = useState<'create' | 'edit' | null>(null)
  const [closingInlineEdit, setClosingInlineEdit] = useState(false)
  const [editingSkillName, setEditingSkillName] = useState('')
  const [draft, setDraft] = useState<InstructionDraft>(EMPTY_DRAFT)
  const [formBusy, setFormBusy] = useState(false)
  const [formError, setFormError] = useState('')
  const [openActionsSkillName, setOpenActionsSkillName] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<CodexInstruction | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const nameInputRef = useRef<HTMLInputElement>(null)

  const loadInstructions = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      setInstructions(await window.marble.listInstructions())
    } catch (error) {
      setLoadError(getErrorMessage(error, 'Unable to load instructions.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadInstructions()
  }, [loadInstructions])

  useEffect(() => {
    if (presentation === 'talk-panel' && formMode) {
      nameInputRef.current?.focus({ preventScroll: true })
    }
  }, [formMode, presentation])

  useEffect(() => {
    if (!openActionsSkillName) {
      return
    }

    function closeActionsFromOutsideClick(event: PointerEvent) {
      if (
        event.target instanceof Element &&
        event.target.closest('[data-instruction-actions]')
      ) {
        return
      }
      setOpenActionsSkillName(null)
    }

    document.addEventListener('pointerdown', closeActionsFromOutsideClick, true)
    return () =>
      document.removeEventListener('pointerdown', closeActionsFromOutsideClick, true)
  }, [openActionsSkillName])

  function openCreateDialog() {
    setOpenActionsSkillName(null)
    setClosingInlineEdit(false)
    setDraft(EMPTY_DRAFT)
    setEditingSkillName('')
    setFormError('')
    setFormMode('create')
  }

  function openEditDialog(instruction: CodexInstruction) {
    setOpenActionsSkillName(null)
    setClosingInlineEdit(false)
    setDraft({
      name: instruction.name,
      description: instruction.description,
      playbook: instruction.playbook,
    })
    setEditingSkillName(instruction.skillName)
    setFormError('')
    setFormMode('edit')
  }

  function closeFormDialog() {
    if (formBusy) {
      return
    }
    if (talkPanel && formMode === 'edit') {
      setClosingInlineEdit(true)
    }
    setFormMode(null)
  }

  const canSave =
    draft.name.trim().length > 0 &&
    draft.description.trim().length > 0 &&
    draft.playbook.trim().length > 0

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSave || formBusy || !formMode) {
      return
    }

    const submittedMode = formMode
    const previousSkillName = editingSkillName
    setFormBusy(true)
    setFormError('')
    try {
      const saved = submittedMode === 'edit'
        ? await window.marble.updateInstruction({ skillName: previousSkillName, ...draft })
        : await window.marble.createInstruction(draft)
      setInstructions((current) => {
        const withoutPrevious = submittedMode === 'edit'
          ? current.filter((instruction) => instruction.skillName !== previousSkillName)
          : current
        return [...withoutPrevious, saved].sort((left, right) =>
          left.name.localeCompare(right.name),
        )
      })
      if (talkPanel && submittedMode === 'edit') {
        setClosingInlineEdit(true)
      } else {
        setDraft(EMPTY_DRAFT)
        setEditingSkillName('')
      }
      setFormMode(null)
    } catch (error) {
      setFormError(
        getErrorMessage(
          error,
          submittedMode === 'edit'
            ? 'Unable to update instructions.'
            : 'Unable to create instructions.',
        ),
      )
      await loadInstructions()
    } finally {
      setFormBusy(false)
    }
  }

  function requestDelete(instruction: CodexInstruction) {
    setOpenActionsSkillName(null)
    setDeleteError('')
    setDeleteTarget(instruction)
  }

  function closeDeleteDialog() {
    if (deleteBusy) {
      return
    }
    setDeleteTarget(null)
    setDeleteError('')
  }

  async function handleDelete() {
    if (!deleteTarget || deleteBusy) {
      return
    }

    setDeleteBusy(true)
    setDeleteError('')
    try {
      await window.marble.deleteInstruction(deleteTarget.skillName)
      setInstructions((current) =>
        current.filter((instruction) => instruction.skillName !== deleteTarget.skillName),
      )
      setDeleteTarget(null)
    } catch (error) {
      setDeleteError(getErrorMessage(error, 'Unable to delete instructions.'))
      await loadInstructions()
    } finally {
      setDeleteBusy(false)
    }
  }

  const talkPanel = presentation === 'talk-panel'
  const inlineCreateOpen = talkPanel && formMode === 'create'
  const inlineEditOpen = talkPanel && formMode === 'edit'
  const inlineFormOpen = inlineCreateOpen || inlineEditOpen
  const renderingEditForm = formMode === 'edit' || closingInlineEdit

  function renderInstructionForm(inline: boolean) {
    return (
      <form
        onSubmit={handleSave}
        className={inline ? 'relative p-4' : 'flex min-h-0 flex-1 flex-col'}
      >
        {inline ? (
          <div
            className={
              renderingEditForm
                ? 'absolute right-3 top-3'
                : 'flex items-center justify-between gap-3'
            }
          >
            {renderingEditForm ? null : (
              <p className="text-sm font-semibold text-[#e4e8ed]">
                Add new instruction
              </p>
            )}
            <button
              type="button"
              onClick={closeFormDialog}
              disabled={formBusy}
              className="grid size-7 shrink-0 place-items-center rounded-full text-[#788390] transition hover:bg-white/8 hover:text-white disabled:opacity-40"
              aria-label={renderingEditForm ? 'Cancel editing instruction' : 'Cancel new instruction'}
              title={renderingEditForm ? 'Cancel editing instruction' : 'Cancel new instruction'}
            >
              <X className="size-3.5" />
            </button>
          </div>
        ) : null}

        <div
          className={
            inline
              ? `${renderingEditForm ? '' : 'mt-4 '}space-y-4`
              : 'min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5'
          }
        >
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-[#d0d6dd]">
              Instruction name
            </span>
            <input
              ref={nameInputRef}
              value={draft.name}
              onChange={(event) => {
                setDraft((current) => ({ ...current, name: event.target.value }))
                setFormError('')
              }}
              placeholder="Weekly status report"
              autoComplete="off"
              className="w-full rounded-lg border border-white/8 bg-[rgba(18,22,28,0.6)] px-3.5 py-2.5 text-sm text-[#d0d6dd] outline-none transition placeholder:text-[#5a6575] focus:border-[#7aacca]/40 focus:bg-[rgba(18,22,28,0.8)]"
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-medium text-[#d0d6dd]">
              When this applies
            </span>
            <textarea
              value={draft.description}
              onChange={(event) => {
                setDraft((current) => ({ ...current, description: event.target.value }))
                setFormError('')
              }}
              rows={3}
              placeholder="When should Marble read these instructions?"
              className="w-full resize-none rounded-lg border border-white/8 bg-[rgba(18,22,28,0.6)] px-3.5 py-3 text-sm leading-6 text-[#d0d6dd] outline-none transition placeholder:text-[#5a6575] focus:border-[#7aacca]/40 focus:bg-[rgba(18,22,28,0.8)]"
            />
            <p className="mt-2 text-xs text-[#7e8d99]">
              Marble uses this to decide when the instructions apply.
            </p>
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-medium text-[#d0d6dd]">
              Instructions for this task
            </span>
            <textarea
              value={draft.playbook}
              onChange={(event) => {
                setDraft((current) => ({ ...current, playbook: event.target.value }))
                setFormError('')
              }}
              rows={inline ? 6 : 10}
              placeholder="Provide instructions on how to perform the work."
              className="w-full resize-y rounded-lg border border-white/8 bg-[rgba(18,22,28,0.6)] px-3.5 py-3 text-sm leading-6 text-[#d0d6dd] outline-none transition placeholder:text-[#5a6575] focus:border-[#7aacca]/40 focus:bg-[rgba(18,22,28,0.8)]"
            />
          </label>

          {formError ? (
            <p className="rounded-lg bg-red-900/20 px-3 py-2.5 text-sm text-red-300">
              {formError}
            </p>
          ) : null}
        </div>

        <div
          className={
            inline
              ? 'mt-5 flex items-center justify-end gap-2'
              : 'flex items-center justify-end gap-2 border-t border-white/8 px-6 py-4'
          }
        >
          <button
            type="button"
            onClick={closeFormDialog}
            disabled={formBusy}
            className="rounded-lg border border-white/8 bg-white/5 px-4 py-2 text-sm font-medium text-[#d0d6dd] transition hover:bg-white/8 disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSave || formBusy}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2f4554] px-4 py-2 text-sm font-medium text-[#dce9f2] transition hover:bg-[#3a5568] disabled:opacity-40"
          >
            {formBusy ? <LoaderCircle className="size-4 animate-spin" /> : null}
            {renderingEditForm ? 'Save changes' : 'Create'}
          </button>
        </div>
      </form>
    )
  }

  return (
    <>
      <section
        className={
          talkPanel
            ? 'marble-fade-in flex min-h-0 flex-1 flex-col pb-7 pt-14'
            : 'rounded-2xl border border-white/6 bg-[rgba(16,20,25,0.65)] p-5 lg:col-span-2'
        }
      >
        <div className={`flex items-start justify-between gap-4 ${talkPanel ? 'px-7' : ''}`}>
          <div className="min-w-0">
            {talkPanel ? (
              <h2 className="font-serif text-2xl leading-tight tracking-[-0.02em] text-[#f1efe6]">
                Instructions
              </h2>
            ) : (
              <div className="flex items-center gap-2">
                <FileText className="size-4 text-[#7aacca]" />
                <p className="text-sm font-medium text-[#d0d6dd]">Instructions</p>
              </div>
            )}
            {talkPanel ? null : (
              <p className="mt-2 text-xs leading-5 text-[#8ea0ae]">
                Add repeatable playbooks Marble can use when a task matches their description.
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {talkPanel ? null : (
              <button
                type="button"
                onClick={openCreateDialog}
                className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/8 bg-white/5 px-3 py-2 text-xs font-medium text-[#d0d6dd] transition hover:bg-white/8"
              >
                <Plus className="size-3.5" />
                Add instructions
              </button>
            )}
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                className="grid size-8 shrink-0 place-items-center rounded-full text-[#8fa1b0] transition hover:bg-white/8 hover:text-[#eef3f7]"
                aria-label="Close instructions"
                title="Close instructions"
              >
                <X className="size-4" />
              </button>
            ) : null}
          </div>
        </div>

        <div className={talkPanel ? 'min-h-0 flex-1 overflow-y-auto px-7' : ''}>
          {loadError ? (
            <p className="mt-4 rounded-lg bg-red-900/20 px-3 py-2 text-xs text-red-300">
              {loadError}
            </p>
          ) : null}

          <div className={`${talkPanel ? 'mt-6' : 'mt-4'} rounded-xl border border-white/8`}>
            {loading ? (
              <div className="flex items-center gap-2 px-4 py-4 text-xs text-[#8ea0ae]">
                <LoaderCircle className="size-3.5 animate-spin" />
                Loading instructions...
              </div>
            ) : instructions.length === 0 ? (
              <p className="px-4 py-4 text-xs text-[#7e8d99]">No instructions added yet.</p>
            ) : (
              <ul className="divide-y divide-white/8">
                {instructions.map((instruction) => {
                  const editingThisInstruction =
                    inlineEditOpen && editingSkillName === instruction.skillName
                  const renderingThisInstruction =
                    talkPanel &&
                    renderingEditForm &&
                    editingSkillName === instruction.skillName

                  return (
                    <li key={instruction.skillName} className="group/instruction relative">
                      <div
                        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                          editingThisInstruction
                            ? 'pointer-events-none grid-rows-[0fr] opacity-0'
                            : 'grid-rows-[1fr] opacity-100'
                        }`}
                      >
                        <div className={`min-h-0 ${editingThisInstruction ? 'overflow-hidden' : 'overflow-visible'}`}>
                          <div className="flex items-start gap-4 px-4 py-3.5">
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-[#e4e8ed]">
                                {instruction.name}
                              </p>
                              <p className="mt-1 text-xs leading-5 text-[#8ea0ae]">
                                {instruction.description}
                              </p>
                            </div>
                            <div className="relative shrink-0" data-instruction-actions>
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenActionsSkillName((current) =>
                                    current === instruction.skillName
                                      ? null
                                      : instruction.skillName,
                                  )
                                }
                                className={`grid size-7 place-items-center rounded-md text-[#788390] transition hover:bg-white/8 hover:text-[#d0d6dd] focus-visible:opacity-100 group-hover/instruction:opacity-100 ${
                                  openActionsSkillName === instruction.skillName
                                    ? 'bg-white/8 opacity-100 text-[#d0d6dd]'
                                    : 'opacity-0'
                                }`}
                                aria-haspopup="menu"
                                aria-expanded={openActionsSkillName === instruction.skillName}
                                aria-label={`Actions for ${instruction.name}`}
                                title="Instruction actions"
                              >
                                <MoreHorizontal className="size-4" />
                              </button>
                              {openActionsSkillName === instruction.skillName ? (
                                <div
                                  role="menu"
                                  className="absolute right-0 top-8 z-20 min-w-28 overflow-hidden rounded-xl border border-white/10 bg-[rgba(18,22,28,0.98)] p-1 shadow-xl"
                                >
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => openEditDialog(instruction)}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#d0d6dd] transition hover:bg-white/8 hover:text-[#eef3f7]"
                                  >
                                    <Pencil className="size-3.5 shrink-0" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => requestDelete(instruction)}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-red-200 transition hover:bg-red-500/10"
                                  >
                                    <Trash2 className="size-3.5 shrink-0" />
                                    Delete
                                  </button>
                                </div>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </div>
                      <div
                        aria-hidden={!editingThisInstruction}
                        onTransitionEnd={(event) => {
                          if (
                            event.target !== event.currentTarget ||
                            event.propertyName !== 'grid-template-rows' ||
                            editingThisInstruction ||
                            !closingInlineEdit ||
                            editingSkillName !== instruction.skillName
                          ) {
                            return
                          }
                          setClosingInlineEdit(false)
                          setEditingSkillName('')
                          setDraft(EMPTY_DRAFT)
                        }}
                        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                          editingThisInstruction
                            ? 'grid-rows-[1fr] opacity-100'
                            : 'pointer-events-none grid-rows-[0fr] opacity-0'
                        }`}
                      >
                        <div className="min-h-0 overflow-hidden">
                          {renderingThisInstruction ? renderInstructionForm(true) : null}
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
          {talkPanel ? (
            <div
              className={`mt-3 overflow-hidden rounded-xl border transition-colors duration-300 ${
                inlineCreateOpen
                  ? 'border-white/10 bg-[rgba(18,22,28,0.5)]'
                  : 'border-dashed border-white/12 bg-white/[0.02]'
              }`}
            >
              <div
                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                  inlineCreateOpen
                    ? 'invisible grid-rows-[0fr] opacity-0'
                    : 'visible grid-rows-[1fr] opacity-100'
                }`}
              >
                <div className="min-h-0 overflow-hidden">
                  <button
                    type="button"
                    onClick={openCreateDialog}
                    className="inline-flex w-full items-center justify-center gap-2 px-4 py-5 text-sm font-medium text-[#9fb0bd] outline-none transition hover:bg-white/[0.04] hover:text-[#dce9f2] focus-visible:bg-white/[0.04] focus-visible:text-[#dce9f2]"
                  >
                    <Plus className="size-4" />
                    Add new instruction
                  </button>
                </div>
              </div>
              <div
                aria-hidden={!inlineCreateOpen}
                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                  inlineCreateOpen
                    ? 'visible grid-rows-[1fr] opacity-100'
                    : 'invisible grid-rows-[0fr] opacity-0'
                }`}
              >
                <div className="min-h-0 overflow-hidden">
                  {renderInstructionForm(true)}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {formMode && !inlineFormOpen ? (
        <ModalLayer
          onDismiss={closeFormDialog}
          dismissDisabled={formBusy}
          labelledBy="instructions-form-title"
          zIndexClassName="z-[70]"
          initialFocusRef={nameInputRef}
          panelClassName="flex max-h-[calc(100vh-4rem)] w-full max-w-[680px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(180deg,rgba(33,38,44,0.98)_0%,rgba(23,28,34,0.98)_100%)] shadow-2xl"
        >
          <div className="flex items-start justify-between gap-4 border-b border-white/8 px-6 py-5">
            <div className="min-w-0">
              <h2 id="instructions-form-title" className="text-lg font-semibold text-[#e4e8ed]">
                {formMode === 'edit' ? 'Edit instructions' : 'Write instructions'}
              </h2>
              <p className="mt-1.5 max-w-[560px] text-sm leading-5 text-[#8f9daa]">
                Think of instructions like a Standard Operating Procedure (SOP). When you're
                particular about how something should be done, tell Marble about it here.
              </p>
            </div>
            <button
              type="button"
              onClick={closeFormDialog}
              disabled={formBusy}
              className="rounded-md p-1.5 text-[#788390] transition hover:bg-white/8 hover:text-white disabled:opacity-40"
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
          </div>

          {renderInstructionForm(false)}
        </ModalLayer>
      ) : null}

      {deleteTarget ? (
        <ModalLayer
          onDismiss={closeDeleteDialog}
          dismissDisabled={deleteBusy}
          labelledBy="delete-instructions-title"
          describedBy="delete-instructions-description"
          zIndexClassName="z-[70]"
          panelClassName="w-full max-w-[440px] overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(180deg,rgba(33,38,44,0.98)_0%,rgba(23,28,34,0.98)_100%)] shadow-2xl"
        >
          <div className="px-6 py-5">
            <h2 id="delete-instructions-title" className="text-lg font-semibold text-[#e4e8ed]">
              Delete instructions?
            </h2>
            <p id="delete-instructions-description" className="mt-3 text-sm leading-6 text-[#9fb0bd]">
              Marble will stop using <span className="font-medium text-[#e4e8ed]">{deleteTarget.name}</span> in new tasks.
            </p>
            {deleteError ? (
              <p className="mt-4 rounded-lg bg-red-900/20 px-3 py-2.5 text-sm text-red-300">
                {deleteError}
              </p>
            ) : null}
          </div>
          <div className="flex justify-end gap-2 border-t border-white/8 px-6 py-4">
            <button
              type="button"
              onClick={closeDeleteDialog}
              disabled={deleteBusy}
              className="rounded-lg border border-white/8 bg-white/5 px-4 py-2 text-sm font-medium text-[#d0d6dd] transition hover:bg-white/8 disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={deleteBusy}
              className="inline-flex items-center gap-2 rounded-lg bg-red-500/80 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-500 disabled:opacity-40"
            >
              {deleteBusy ? <LoaderCircle className="size-4 animate-spin" /> : null}
              Delete
            </button>
          </div>
        </ModalLayer>
      ) : null}
    </>
  )
}

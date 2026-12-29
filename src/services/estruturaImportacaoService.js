import { requireAuthenticatedUser } from './authService'
import { supabase } from './supabase'

const disciplinaColumns = 'id, processo_seletivo_id, nome, peso, created_at, updated_at'
const conteudoColumns =
  'id, disciplina_id, nome, descricao, nivel_conhecimento, created_at, updated_at'

export async function importarEstrutura(processoId, estrutura) {
  await requireAuthenticatedUser()

  const { data: disciplinasCriadas, error: erroDisciplinas } = await supabase
    .from('disciplina')
    .insert(estrutura.disciplinas.map((disciplina) => ({
      processo_seletivo_id: processoId,
      nome: disciplina.nome,
      peso: disciplina.peso,
    })))
    .select(disciplinaColumns)

  if (erroDisciplinas) {
    throw new Error(erroDisciplinas.message)
  }

  const disciplinaPorNome = new Map(
    disciplinasCriadas.map((disciplina) => [disciplina.nome.toLocaleLowerCase(), disciplina]),
  )
  const conteudosParaCriar = estrutura.disciplinas.flatMap((disciplina) => {
    const disciplinaCriada = disciplinaPorNome.get(disciplina.nome.toLocaleLowerCase())
    return disciplina.conteudos.map((conteudo) => ({
      disciplina_id: disciplinaCriada.id,
      nome: conteudo.nome,
      descricao: conteudo.descricao,
      nivel_conhecimento: conteudo.nivel_conhecimento,
    }))
  })

  let conteudosCriados = []
  if (conteudosParaCriar.length) {
    try {
      const resultado = await supabase
        .from('conteudo')
        .insert(conteudosParaCriar)
        .select(conteudoColumns)

      if (resultado.error) {
        throw new Error(resultado.error.message)
      }
      conteudosCriados = resultado.data
    } catch (error) {
      let erroRollback
      try {
        const resultadoRollback = await supabase
          .from('disciplina')
          .delete()
          .in('id', disciplinasCriadas.map((disciplina) => disciplina.id))
        erroRollback = resultadoRollback.error
      } catch (rollbackError) {
        erroRollback = rollbackError
      }

      if (erroRollback) {
        throw new Error(
          `Não foi possível salvar os conteúdos (${error.message}) nem desfazer as disciplinas criadas (${erroRollback.message}).`,
          { cause: error },
        )
      }
      throw error
    }
  }

  const conteudosPorDisciplina = new Map()
  for (const conteudo of conteudosCriados) {
    const conteudos = conteudosPorDisciplina.get(conteudo.disciplina_id) ?? []
    conteudos.push({ ...conteudo, listaQuestoes: [] })
    conteudosPorDisciplina.set(conteudo.disciplina_id, conteudos)
  }

  return estrutura.disciplinas.map((disciplina) => {
    const criada = disciplinaPorNome.get(disciplina.nome.toLocaleLowerCase())
    return {
      ...criada,
      conteudos: conteudosPorDisciplina.get(criada.id) ?? [],
    }
  })
}

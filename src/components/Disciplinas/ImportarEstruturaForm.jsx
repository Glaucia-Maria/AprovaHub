import { useState } from 'react'

function validarEstrutura(valor) {
  if (!valor || typeof valor !== 'object' || !Array.isArray(valor.disciplinas)) {
    throw new Error('O arquivo deve conter uma lista "disciplinas".')
  }
  if (!valor.disciplinas.length) {
    throw new Error('Adicione ao menos uma disciplina ao arquivo.')
  }

  const nomesDisciplinas = new Set()
  const disciplinas = valor.disciplinas.map((disciplina, indice) => {
    if (!disciplina || typeof disciplina !== 'object' || Array.isArray(disciplina)) {
      throw new Error(`A disciplina ${indice + 1} precisa ser um objeto JSON.`)
    }
    const nome = typeof disciplina?.nome === 'string' ? disciplina.nome.trim() : ''
    if (!nome || nome.length > 150) {
      throw new Error(`A disciplina ${indice + 1} precisa ter um nome de até 150 caracteres.`)
    }
    const chaveNome = nome.toLocaleLowerCase()
    if (nomesDisciplinas.has(chaveNome)) {
      throw new Error(`A disciplina "${nome}" aparece mais de uma vez no arquivo.`)
    }
    nomesDisciplinas.add(chaveNome)

    const peso = disciplina.peso === undefined ? 1 : disciplina.peso
    if (typeof peso !== 'number' || !Number.isFinite(peso) || peso <= 0) {
      throw new Error(`O peso da disciplina "${nome}" precisa ser maior que zero.`)
    }

    const conteudosOriginais = disciplina.conteudos === undefined ? [] : disciplina.conteudos
    if (!Array.isArray(conteudosOriginais)) {
      throw new Error(`Os conteúdos da disciplina "${nome}" precisam estar em uma lista.`)
    }

    const conteudos = conteudosOriginais.map((conteudo, conteudoIndice) => {
      if (!conteudo || typeof conteudo !== 'object' || Array.isArray(conteudo)) {
        throw new Error(`O conteúdo ${conteudoIndice + 1} da disciplina "${nome}" precisa ser um objeto JSON.`)
      }
      const nomeConteudo = typeof conteudo?.nome === 'string' ? conteudo.nome.trim() : ''
      if (!nomeConteudo || nomeConteudo.length > 150) {
        throw new Error(
          `O conteúdo ${conteudoIndice + 1} da disciplina "${nome}" precisa ter um nome de até 150 caracteres.`,
        )
      }

      const nivel = conteudo.nivel_conhecimento === undefined ? 1 : conteudo.nivel_conhecimento
      if (typeof nivel !== 'number' || !Number.isInteger(nivel) || nivel < 1 || nivel > 5) {
        throw new Error(`O nível do conteúdo "${nomeConteudo}" precisa ser um número de 1 a 5.`)
      }

      const descricao = conteudo.descricao ?? ''
      if (typeof descricao !== 'string') {
        throw new Error(`A descrição do conteúdo "${nomeConteudo}" precisa ser um texto.`)
      }

      return { nome: nomeConteudo, descricao: descricao.trim(), nivel_conhecimento: nivel }
    })

    return { nome, peso, conteudos }
  })
  return disciplinas
}

function ImportarEstruturaForm({ onImport, isSaving }) {
  const [estrutura, setEstrutura] = useState(null)
  const [nomeArquivo, setNomeArquivo] = useState('')
  const [mensagem, setMensagem] = useState('')
  const [fileInputKey, setFileInputKey] = useState(0)

  async function handleFileChange(event) {
    const arquivo = event.target.files?.[0]
    setEstrutura(null)
    setMensagem('')
    setNomeArquivo('')
    if (!arquivo) return

    try {
      const valor = JSON.parse(await arquivo.text())
      const disciplinas = validarEstrutura(valor)
      setEstrutura({ disciplinas })
      setNomeArquivo(arquivo.name)
    } catch (error) {
      setMensagem(error instanceof SyntaxError
        ? 'O arquivo não contém um JSON válido.'
        : error.message)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!estrutura) return

    const resultado = await onImport(estrutura)
    if (!resultado) return

    const totalConteudos = resultado.reduce(
      (total, disciplina) => total + disciplina.conteudos.length,
      0,
    )
    setMensagem(
      `Importadas ${resultado.length} disciplinas e ${totalConteudos} conteúdos.`,
    )
    setEstrutura(null)
    setNomeArquivo('')
    setFileInputKey((key) => key + 1)
  }

  return (
    <details className="structure-import">
      <summary>Importar disciplinas e conteúdos por JSON</summary>
      <form className="structure-import-form" onSubmit={handleSubmit}>
        <p>Selecione um arquivo JSON com as disciplinas e seus conteúdos.</p>
        <div className="form-field">
          <label htmlFor="estrutura-json">Arquivo JSON</label>
          <input
            key={fileInputKey}
            id="estrutura-json"
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            disabled={isSaving}
          />
        </div>
        {estrutura && (
          <p role="status">
            {nomeArquivo}: {estrutura.disciplinas.length} disciplinas prontas para importar.
          </p>
        )}
        {mensagem && (
          <p className={estrutura ? 'import-message' : 'import-message import-message--error'} role={estrutura ? 'status' : 'alert'}>
            {mensagem}
          </p>
        )}
        <button
          className="button button--secondary"
          type="submit"
          disabled={!estrutura || isSaving}
        >
          {isSaving ? 'Importando...' : 'Importar arquivo'}
        </button>
        <details className="structure-import-example">
          <summary>Ver formato esperado</summary>
          <pre>{`{
  "disciplinas": [
    {
      "nome": "Língua Portuguesa",
      "peso": 1,
      "conteudos": [
        {
          "nome": "Interpretação de textos",
          "descricao": "Ideias principais e inferências",
          "nivel_conhecimento": 1
        }
      ]
    }
  ]
}`}</pre>
          <p>O peso e o nível são opcionais (padrões: 1). O nível deve ser de 1 a 5.</p>
        </details>
      </form>
    </details>
  )
}

export default ImportarEstruturaForm

//controllers/caixaControlller.js

import * as caixaService from '../services/caixaService.js'
import * as movimentacoesCaixaService from '../services/movimentacoesCaixaService.js'
import { responderErro, parseId } from '../utils/erros.js'

// Venda NÃO entra aqui: ela só nasce de um recebimento (registrarRecebimento)
const CATEGORIAS_MANUAIS = ['Despesa', 'Suprimento', 'Outro']

// Despesa sempre sai do caixa, suprimento sempre entra. "Outro" pode ser os dois.
const TIPO_POR_CATEGORIA = { Despesa: 'Saida', Suprimento: 'Entrada' }

const valorValido = valor =>
    valor !== undefined &&
    valor !== null &&
    valor !== '' &&
    Number.isFinite(Number(valor))

async function buscarCaixaPorId(req, res) {
    try{
        const { id } =parseID(req.params) 
    
        if(!id){
            return res.status(400).json({ erro: 'ID do caixa inválido' })
        }
        const caixa = await caixaService.buscarCaixaPorId(id);

        if (!caixa) {
            return res.status(404).json({ erro: 'Caixa não encontrado' })
        }

        res.json(caixa);
    }catch(error){
        responderErro(res, error, 'Erro ao buscar caixa')
    }
}

async function listarCaixas(req, res) {
    try {
        const caixas = await caixaService.listarCaixas()
        res.json(caixas)
      } catch (error) {
        responderErro(res, error, 'Erro ao listar caixas')
      }
}

async function buscarCaixaAberto(req, res) {
    try {
        const caixa = await caixaService.buscarCaixaAberto()
        if (!caixa) {
            return res.status(404).json({ erro: 'Nenhum caixa aberto' })
        }
        res.json(caixa)
      } catch (error) {
        responderErro(res, error, 'Erro ao buscar caixa aberto')
      }
}

async function listarMovimentacoesPorCaixa(req, res) {
    try {
        const id = parseId(req.params.id)

        if (!id) {
            return res.status(400).json({ erro: 'ID do caixa inválido' })
        }

        const caixa = await caixaService.buscarCaixaPorId(id)

        if (!caixa) {
            return res.status(404).json({ erro: 'Caixa não encontrado' })
        }
        const movimentacoes = await movimentacoesCaixaService.listarMovimentacoesPorCaixa(id)
        res.json(movimentacoes)
      } catch (error) {
        responderErro(res, error, 'Erro ao listar movimentações')
      }
}

async function abrirCaixa(req, res) {
    try{

        const { valor_inicial }= req.body

        if (!valorValido(valor_inicial) || Number(valor_inicial) < 0) {
            return res.status(400).json({
                erro: 'O valor inicial deve ser um número maior ou igual a zero.'
            })
        }

        const caixa = await caixaService.abrirCaixa({
            valor_inicial: Number(valor_inicial),
            funcionario_abertura_id: req.usuario.id
        })
        res.status(201).json({ message: 'Caixa aberto com sucesso!', caixa });        
    }catch(error){
        responderErro(res, error, 'Erro ao abrir caixa')
    }
    
}

async function registrarMovimentacao(req, res) {
    try {
        const caixa_id = parseId(req.params.id)
        const { tipo, categoria, descricao, valor } = req.body

        if (!caixa_id) {
            return res.status(400).json({ message: 'O ID do caixa invalido.' });
        }

        if (tipo !== 'Entrada' && tipo !== 'Saida') {
            return res.status(400).json({ message: 'O tipo precisa ser Entrada ou Saida.' });
        }

        if (categoria === 'Venda') {
            return res.status(400).json({
                erro: 'Movimentações de venda são geradas automaticamente pelos recebimentos.'
            })
        }

        if (!CATEGORIAS_MANUAIS.includes(categoria)) {
            return res.status(400).json({
                erro: `Categoria inválida. Use: ${CATEGORIAS_MANUAIS.join(', ')}.`
            })
        }

        if (TIPO_POR_CATEGORIA[categoria] && TIPO_POR_CATEGORIA[categoria] !== tipo) {
            return res.status(400).json({
                erro: `A categoria ${categoria} deve ser do tipo ${TIPO_POR_CATEGORIA[categoria]}.`
            })
        }

        if (!valorValido(valor) || Number(valor) <= 0) {
            return res.status(400).json({ erro: 'O valor deve ser maior que zero.' })
        }

        const movimentacao = await movimentacoesCaixaService.registrarMovimentacao({
            caixa_id,
            funcionario_id: req.usuario.id,
            tipo,
            categoria,
            descricao,
            valor: Number(valor)
        })
        res.status(201).json({ message: 'Caixa movimentado com sucesso!', movimentacao });
    } catch (error) {
        responderErro(res, error, 'Erro ao movimentar caixa')
    }
}

async function calcularSaldoCaixa(req, res) {
    try {
        const id = parseId(req.params.id)

        if (!id) {
            return res.status(400).json({ erro: 'ID do caixa inválido' })
        }
        // A conta é feita em centavos no service (404 se o caixa não existir)
        const { valor_inicial, total_entradas, total_saidas, saldo } =
            await caixaService.calcularSaldoCaixa(id)

        res.json({
            caixa_id: id,
            valor_inicial,
            total_entradas,
            total_saidas,
            saldo_final: saldo
        });

    } catch (error) {
        responderErro(res, error, 'Erro ao calcular saldo do caixa');
    }
}

async function fecharCaixa(req, res) {
    try {
        const id = parseId(req.params.id)
        const { valor_fechamento } = req.body;

        if (!id) {
            return res.status(400).json({ erro: 'ID do caixa inválido' })
        }

        if (!valorValido(valor_fechamento) || Number(valor_fechamento) < 0) {
            return res.status(400).json({ erro: 'Informe um valor de fechamento válido.' })
        }

        // O valor esperado é calculado pelo service, dentro da transação
        const resultado = await caixaService.fecharCaixa({
            caixa_id: id,
            funcionario_fechamento_id: req.usuario.id,
            valor_fechamento: Number(valor_fechamento)
        })

        res.json({
            message: 'Caixa fechado com sucesso!',
            caixa: resultado.caixa,
            valor_inicial: resultado.valor_inicial,
            total_entradas: resultado.total_entradas,
            total_saidas: resultado.total_saidas,
            valor_fechamento_esperado: resultado.valor_fechamento_esperado,
            valor_fechamento: Number(valor_fechamento),
            diferenca: resultado.diferenca
        })

    } catch (error) {
        responderErro(res, error, 'Erro ao fechar caixa')
    }
}

export {
    buscarCaixaPorId,
    listarCaixas,
    listarMovimentacoesPorCaixa,
    buscarCaixaAberto,
    abrirCaixa, 
    registrarMovimentacao,
    calcularSaldoCaixa,
    fecharCaixa
}
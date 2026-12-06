import * as recebimentosService from '../services/recebimentosService.js'
import * as alocacoesRecebimentoService from '../services/alocacoesRecebimentoService.js'
import { responderErro, parseId } from '../utils/erros.js'

async function listarRecebimentos(req, res) {
    try {
        const recebimentos = await recebimentosService.listarRecebimentos()
        res.json(recebimentos)
    } catch (error) {
        responderErro(res, error, 'Erro ao listar recebimentos')
    }
}

async function buscarRecebimentoPorId(req, res) {
    try{
        const id = parseId(req.params.id)
    
        if(!id){
            return res.status(404).json({ erro: 'ID do recebimento invalido' })
        }

        const recebimento = await recebimentosService.buscarRecebimentoPorId(id)
        if (!recebimento) {
            return res.status(404).json({ erro: 'Recebimento não encontrado' })
        }
        res.json(recebimento);
    }catch(error){
        responderErro(res, error, 'Erro ao buscar recebimento')
    }
}

async function listarRecebimentosPorCliente(req, res) {
    try{
        const cliente_id = parseId(req.params.cliente_id)

        if (!cliente_id) {
            return res.status(400).json({ erro: 'ID do cliente inválido' })
        }

        const recebimentos = await recebimentosService.listarRecebimentosPorCliente(cliente_id);
        res.json(recebimentos);
    }catch(error){
        responderErro(res, error, 'Erro ao listar recebimentos do cliente')
    }
}

async function listarAlocacoesPorRecebimento(req, res) {
    try{
        const id = parseId(req.params.id)

        if (!id) {
            return res.status(400).json({ erro: 'ID do recebimento inválido' })
        }

        const recebimento = await recebimentosService.buscarRecebimentoPorId(id)

        if (!recebimento) {
            return res.status(404).json({ erro: 'Recebimento não encontrado' })
        }

        const alocacoes = await alocacoesRecebimentoService.listarAlocacoesPorRecebimento(id)
        res.json(alocacoes);
    }catch(error){
        responderErro(res, error, 'Erro ao listar alocações')
    }
}

async function registrarRecebimento(req, res) {
    try{
        const { cliente_id, valor_total, forma_pagamento, referencia, observacao,alocacoes } = req.body

        if (!parseId(!cliente_id)) {
            return res.status(400).json({ message: 'O ID do cliente é obrigatório para registrar o recebimento.' });
        }

        if (
            valor_total === undefined || 
            valor_total === null ||
            valor_total === '' ||
            !Number.isFinite(Number(valor_total)) ||
            Number(valor_total) <= 0
        ) {
            return res.status(400).json({ message: 'O valor total deve ser maior que zero.'})
        }

        if (!recebimentosService.FORMAS_PAGAMENTO.includes(forma_pagamento)) {
            return res.status(400).json({ erro: 'Forma de pagamento inválida.' })
        }

        if (!Array.isArray(alocacoes) || alocacoes.length === 0) {
            return res.status(400).json({
                erro: 'Informe as contas que receberão o pagamento.'
            })
        }

        // Só os campos esperados: funcionario_id vem SEMPRE do usuário logado
        const recebimento = await recebimentosService.registrarRecebimento({
            cliente_id,
            funcionario_id: req.usuario.id,
            valor_total,
            forma_pagamento,
            referencia,
            observacao,
            alocacoes
        })

        res.status(201).json({ message: 'Recebimento registrado com sucesso!', recebimento });
    }catch(error){
        responderErro(res, error, 'Erro ao registrar recebimento')
    }
}

async function estornarRecebimento(req, res) {
    try {
        const id  = parseId(req.params.id)

        if (!id) {
            return res.status(400).json({ message: 'O ID do recebimento é obrigatório para estornar o recebimento.' });
        }

        const estorno = await recebimentosService.estornarRecebimento(id, req.usuario.id)
        res.json({ message: 'Estorno feito com sucesso!', estorno });
    } catch (error) {
        responderErro(res, error, 'Erro ao fazer estorno')
    }
}

export {
    listarRecebimentos,
    buscarRecebimentoPorId,
    listarRecebimentosPorCliente,
    listarAlocacoesPorRecebimento,
    registrarRecebimento,
    estornarRecebimento
}
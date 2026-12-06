import * as recebimentosService from '../services/recebimentosService.js'
import { listarAlocacoesPorRecebimento } from '../services/alocacoesRecebimentoService.js';

async function listarRecebimentos(req, res) {
    try {
            const recebimentos = await recebimentosService.listarRecebimentos()
            res.json(recebimentos)
          } catch (error) {
            console.error('Erro ao listar recebimentos:', error)
            res.status(500).json({ erro: 'Erro interno do servidor' })
          }
}

async function buscarRecebimentoPorId(req, res) {
    try{
            const { id } = req.params
            const recebimento = await recebimentosService.buscarRecebimentoPorId(id);
    
            if(!recebimento){
                return res.status(404).json({ erro: 'recebimento não encontrado' })
            }
            res.json(recebimento);
        }catch(error){
            console.error('Erro ao buscar recebimento:', error);
            res.status(500).json({erro: 'Erro interno do servidor'})
        }
}

async function listarRecebimentosPorCliente(req, res) {
    try{
        const { cliente_id } = req.params
        const recebimentos = await recebimentosService.listarRecebimentosPorCliente(cliente_id);
    
        if(!recebimentos){
            return res.status(404).json({ erro: 'Recebimentos não encontrados' })
        }
        res.json(recebimentos);
    }catch(error){
        console.error('Erro ao buscar recebimento:', error);
        res.status(500).json({erro: 'Erro interno do servidor'})
    }
}

async function listarAlocacoesPorRecebimento(req, res) {
    try{
        const alocacoes = await alocacoesRecebimentoService.listarAlocacoesPorRecebimento()
        if(!alocacoes){
            return res.status(404).json({ erro: 'Alocacoes não encontradas' })
        }
        res.json(alocacoes);
    }catch(error){
        console.error('Erro ao buscar alocacao:', error);
        res.status(500).json({erro: 'Erro interno do servidor'})
    }
}

async function registrarRecebimento(req, res) {
    try{
        const { cliente_id, valor_total, forma_pagamento } = req.body

        if (!cliente_id) {
            return res.status(400).json({ message: 'O ID do cliente é obrigatório para registrar o recebimento.' });
        }

        if (valor_total === undefined || valor_total <= 0 ) {
            return res.status(400).json({ message: 'Valor maior que zaro e obrigatórios para registrar movimentações.'})
        }

        const formasPagamentoValidas = [ 'Dinheiro', 'Pix', 'Cartao_credito', 'Cartao_debito', 'Transferencia', 'Boleto', 'Outro' ]

        if (!formasPagamentoValidas.includes(forma_pagamento)) {
            return res.status(400).json({
                message: 'Forma de pagamneto inválido.'
            });
        }

        const dados = {
            ...req.body,
            funcionario_id: req.usuario.id
        }

        const recebimento = await recebimentosService.registrarRecebimento(dados)
        res.status(201).json({ message: 'Recebimento registrado com sucesso!', recebimento });
    }catch(error){
        console.error('Erro ao registrar recebimento:', error)
        res.status(500).json({ erro: 'Erro interno do servidor' })
    }
}

async function estornarRecebimento(req, res) {
    try {
        const { id } = req.body

        if (!id) {
            return res.status(400).json({ message: 'O ID do recebimento é obrigatório para estornar o recebimento.' });
        }

        const dados = {
            ...req.body,
            funcionario_id: req.usuario.id
        }

        const estorno = await recebimentosService.estornarRecebimento(dados)
        res.status(201).json({ message: 'Estorno feito com sucesso!', estorno });
    } catch (error) {
        console.error('Erro ao fazer estorno:', error)
        res.status(500).json({ erro: 'Erro interno do servidor' })
    }
}
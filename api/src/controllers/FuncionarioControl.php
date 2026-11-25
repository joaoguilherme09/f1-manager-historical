<?php
require_once "api/src/models/Cargo.php";
require_once "api/src/DAO/CargoDAO.php";

require_once "api/src/models/Funcionario.php";
require_once "api/src/DAO/FuncionarioDAO.php";

require_once "api/src/http/Response.php";
require_once "api/src/utils/Logger.php";
/**
 * Classe [ControlFuncionario]
 *
 * Esta classe segue a convenção RESTful onde o 
 * - index()     → lista todos os recursos
 * - show($id)   → exibe um recurso específico
 * - store()     → cria um novo recurso
 * - update($id) → atualiza um recurso existente
 * - destroy($id)→ remove um recurso
 *
 * A função utiliza o DAO (Data Access Object) para acessar os dados do banco
 * e retorna uma resposta JSON padronizada com código HTTP correspondente.
 *
 * Esta classe faz parte de uma API REST didática desenvolvida com o objetivo de
 * ensinar, de forma simples e prática, os principais conceitos da arquitetura REST
 * e do padrão de projeto MVC (Model-View-Controller).
 *
 * A API realiza o CRUD completo (Create, Read, Update, Delete) das tabelas `cargo` e `funcionario`,
 * sendo ideal para estudantes e desenvolvedores que estão começando com PHP moderno e boas práticas de organização.
 *
 * A construção passo a passo desta API está disponível gratuitamente na playlist do YouTube:
 * https://www.youtube.com/playlist?list=PLpdOJd7P4_HsiLH8b5uyFAaaox4r547qe
 *
 * @author      Hélio Esperidião
 * @copyright   Copyright (c) 2025 Hélio Esperidião
 * @license     GPL (GNU General Public License)
 * @website http://helioesperidiao.com
 * @github https://github.com/helioesperidiao
 * @linkedin https://www.linkedin.com/in/helioesperidiao/
 * @youtube https://www.youtube.com/c/HélioEsperidião
 */

class FuncionarioControl
{
    /**
     * Recupera todos os cargos cadastrados no banco de dados.
     *
     * Esta função utiliza a camada DAO para buscar todos os registros
     * de cargos e envia uma resposta HTTP com os dados encontrados.
     *
     * @return never Esta função termina a execução com envio de resposta.
     */
    public function index(): never
    {
        // Cria uma instância do DAO para acessar o banco de dados
        $funcionarioDAO = new FuncionarioDAO();

        // Busca todos os cargos cadastrados
        $funcionarios = $funcionarioDAO->readAll();

        // Envia a resposta com os dados obtidos
        (new Response(
            success: true,
            message: 'Dados selecionados com sucesso',
            data: ['funcionarios' => $funcionarios],
            httpCode: 200
        ))->send();
        exit();
    }


    public function controleFuncionarioReadById(int $idFuncionario): never
    {

        $FuncionarioDAO = new FuncionarioDAO();
        $funcionario = $FuncionarioDAO->readById(idFuncionario: $idFuncionario);
        (new Response(
            success: true,
            message: 'Dados selecionados com sucesso',
            data: [
                'funcionarios' => $funcionario
            ],
            httpCode: 200
        ))->send();
    }



    public function store(stdClass $stdFuncionario): never
    {
        $funcionario = new Funcionario();

        $funcionario->setNomeFuncionario(nomeFuncionario: $stdFuncionario->funcionario->nomeFuncionario);
        $funcionario->setEmail(email: $stdFuncionario->funcionario->email);
        $funcionario->setSenha(senha: $stdFuncionario->funcionario->senha);
        $funcionario->setRecebeValeTransporte(recebeValeTransporte: $stdFuncionario->funcionario->recebeValeTransporte);
        $funcionario->getCargo()->setIdCargo(idCargo: $stdFuncionario->funcionario->cargo->idCargo);

        $funcionarioDAO = new FuncionarioDAO();

        $novoFuncionario = $funcionarioDAO->create(funcionario: $funcionario);
        (new Response(
            success: true,
            message: 'Funcionario Cadastrado com sucesso',
            data: [
                'funcionarios' => $novoFuncionario
            ],
            httpCode: 200
        ))->send();

        exit();

    }

    public function destroy($idFuncionario): never
    {


        $funcionarioDAO = new FuncionarioDAO();

        if ($funcionarioDAO->delete(idFuncionario: $idFuncionario)) {
            (new Response(
                success: true,
                message: 'Funcionario excluído com sucesso',
                httpCode: 204
            ))->send();
        } else {
            (new Response(
                success: false,
                message: 'Não foi possível excluir o Funcionario',
                error: [
                    'cod' => 'delete_error',
                    'message' => 'O Funcionario não pode ser excluído'
                ],
                httpCode: 400
            ))->send();
        }
        exit();
    }
    public function edit(stdClass $stdFuncionario): never
    {

        $funcionario = new Funcionario();
        $funcionario->setIdFuncionario(idFuncionario: $stdFuncionario->funcionario->idFuncionario);
        $funcionario->setNomeFuncionario(nomeFuncionario: $stdFuncionario->funcionario->nomeFuncionario);
        $funcionario->setEmail(email: $stdFuncionario->funcionario->email);
        $funcionario->setSenha(senha: $stdFuncionario->funcionario->senha);
        $funcionario->setRecebeValeTransporte(recebeValeTransporte: $stdFuncionario->funcionario->recebeValeTransporte);
        $funcionario->getCargo()->setIdCargo(idCargo: $stdFuncionario->funcionario->cargo->idCargo);

        $funcionarioDAO = new FuncionarioDAO();

        if ($funcionarioDAO->update(funcionario: $funcionario)) {
            (new Response(
                success: true,
                message: 'Funcionario Atualizado com sucesso',
                data: [
                    'funcionarios' => $funcionario
                ],
                httpCode: 200
            ))->send();
        } else {
            (new Response(
                success: true,
                message: 'Funcionario não Atualizado',
                error: [
                    'code' =>"funcionario_update",
                    'message' => "Não foi possível atualizar o funcionário"
                ],
                httpCode: 400
            ))->send();
        }
        exit();
    }



    public function controleFuncionarioCreateFromCSV(array $file): never
    {
        // Obtém o nome temporário do arquivo CSV enviado pelo formulário HTML
        $nomeArquivo = $file["csv"]["tmp_name"];

        // Abre o arquivo CSV no modo de leitura
        $ponteiroArquivo = fopen($nomeArquivo, "r");

        // Loop que lê cada linha do arquivo CSV
        $funcionarioDAO = new FuncionarioDAO();
        $funcionariosCriados = [];
        while (($linhaArguivo = fgetcsv($ponteiroArquivo, 1000, ";")) !== false) {
            // Converte os valores da linha para UTF-8, caso necessário
            $linhaArguivo = array_map("utf8_encode", $linhaArguivo);

            // Cria um novo objeto da classe Cargo
            $funcionario = new Funcionario();
            $funcionario
                ->setIdFuncionario(idFuncionario: $linhaArguivo[0])
                ->setNomeFuncionario(nomeFuncionario: $linhaArguivo[1]);

            // Valida o nome do cargo (ex: não vazio, tamanho adequado, etc.)


            // Garante que o objeto é um cargo válido (evita dados inconsistentes)
            //$this->isNotCargo($cargo);

            $funcionariosCriados[] = $funcionarioDAO->create($funcionario);
        }
        // Envia resposta de sucesso com os dados do novo cargo
        (new Response(
            success: true,
            message: 'Cargos cadastrados com sucesso!',
            data: $funcionariosCriados,
            httpCode: 200
        ))->send();
        exit();
    }





}

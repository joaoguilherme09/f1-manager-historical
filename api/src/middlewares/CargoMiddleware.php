<?php
require_once "api/src/http/Response.php";

/**
 * Classe [CargoMiddleware]
 * Responsável por padronizar a resposta JSON de uma API.
 * Implementa JsonSerializable para permitir conversão personalizada em JSON.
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
class CargoMiddleware
{
    /**
     * Converte uma string JSON em um objeto stdClass.
     *
     * O nome do método, `StringJsonToStdClass`, descreve de forma clara sua funcionalidade. 
     * O prefixo `StringJson` indica que o parâmetro de entrada será uma string no formato JSON, 
     * e o sufixo `ToStdClass` deixa claro que o método realizará a conversão dessa string JSON 
     * para um objeto `stdClass`, que é uma estrutura de objeto genérica em PHP.
     * 
     * O método também realiza a validação do JSON recebido, verificando se ele é válido, 
     * se o objeto "cargo" está presente e se o atributo "nomeCargo" existe. Caso contrário, 
     * ele retorna um erro com a mensagem correspondente.
     * 
     * >> Roteador >> [Middleware] >> Controle >> DAO
     * 
     * @param $requestBody A string JSON contendo os dados do cargo.
     * @return stdClass Retorna um objeto `stdClass` com os dados decodificados ou gera um erro se a validação falhar.
     */
    public function stringJsonToStdClass($requestBody): stdClass
    {
        // Decodifica o JSON para um objeto stdClass
        $stdCargo = json_decode(json: $requestBody);

        // Verifica se houve erro na decodificação (JSON inválido)
        if (json_last_error() !== JSON_ERROR_NONE) {
            (new Response(
                success: false,
                message: 'Cargo inválido',
                error: [
                    'code' => 'validation_error',
                    'mesagem' => 'Json inválido',
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (!isset($stdCargo->cargo)) {  // Verifica se o objeto "cargo" existe
            (new Response(
                success: false,
                message: 'Cargo inválido',
                error: [
                    'code' => 'validation_error',
                    'mesagem' => 'Não foi enviado o objeto Cargo',
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (!isset($stdCargo->cargo->nomeCargo)) {  // Verifica se o atributo "nomeCargo" existe
            (new Response(
                success: false,
                message: 'Cargo inválido',
                error: [
                    'code' => 'validation_error',
                    'mesagem' => 'Não foi eniado o atributo nomeCargo do Cargo',
                ],
                httpCode: 400
            ))->send();
            exit();
        }

        // Cria um novo objeto Cargo e preenche com os dados do JSON
        $cargo = new Cargo();
        $cargo->setNomeCargo(nomeCargo: $stdCargo->cargo->nomeCargo);

        return $stdCargo;
    }

    /**
     * Valida o nome do cargo, verificando se ele não está vazio e tem pelo menos 3 caracteres.
     *
     * O nome do método, `isValidNomeCargo`, é autoexplicativo. O termo "valid" indica que 
     * o objetivo do método é realizar uma validação e o sufixo "NomeCargo" descreve o campo que está sendo validado.
     * 
     * O método verifica se o nome do cargo está vazio ou tem menos de 3 caracteres, retornando uma resposta de erro 
     * com código HTTP 400 caso a validação falhe. Caso contrário, ele retorna o próprio objeto, permitindo o encadeamento de métodos.
     * 
     * >> Roteador >> [Middleware] >> Controle >> DAO
     * 
     * @param $nomeCargo O nome do cargo a ser validado.
     * @return self Retorna o próprio objeto (para encadeamento de métodos) caso a validação seja bem-sucedida.
     */
    public function isValidNomeCargo($nomeCargo): self
    {
        if (!isset($nomeCargo)) {
            (new Response(
                success: false,
                message: 'Cargo inválido',
                error: [
                    'code' => 'validation_error',
                    'message' => 'O cargo não foi enviado'
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (strlen(string: $nomeCargo) < 3) {
            (new Response(
                success: false,
                message: 'Cargo inválido',
                error: [
                    'code' => 'validation_error',
                    'message' => 'O cargo precisa de pelo menos 3 caracteres'
                ],
                httpCode: 400
            ))->send();


            exit(); // Interrompe a execução caso haja erro
        }

        // Verifica se o nome do cargo tem menos de 3 caracteres
        if (!strlen(string: $nomeCargo) > 3) {
            (new Response(
                success: false,
                message: 'Nome do cargo inválido',
                error: [
                    'code' => 'validation_error',
                    'message' => 'O nome do cargo não pode estar vazio ou ter menos que 3 letras',
                ],
                httpCode: 400
            ))->send();

            exit(); // Interrompe a execução caso haja erro
        }

        // Se a validação passar, retorna o próprio objeto para permitir encadeamento
        return $this;
    }

    //>> Roteador >> [Middleware] >> Controle >> DAO
    public function hasCargoByName($nomeCargo): self
    {
        // Instancia o DAO (Data Access Object) para operações com a tabela de cargos
        $cargoDAO = new CargoDAO();

        // Busca um cargo no banco de dados pelo nome fornecido
        $cargo = $cargoDAO->readByName(nomeCargo: $nomeCargo);

        // Se nenhum cargo foi encontrado (não existe cargo com este nome)
        if (isset($cargo)) {
            // Retorna a própria instância para permitir method chaining
            return $this;
        }

        // Se chegou aqui, significa que o não existe
        // Cria e envia uma resposta de erro HTTP 400 (Bad Request)
        (new Response(
            success: false,
            message: "já existe um Cargo cadastrado com o nome ($nomeCargo)",
            error: [
                'code' => 'validation_error',  // Código de erro padrão
                'message' => 'Cargo não cadastrado anteriormente',  // Mensagem descritiva
            ],
            httpCode: 400  // Código HTTP 400 - Bad Request
        ))->send();

        // Termina a execução do script para evitar processamento adicional
        exit();
    }

    /**
     * Verifica se não existe um cargo com o nome especificado.
     * 
     * Este método é usado para validação, garantindo que não haja duplicação de nomes de cargos.
     * Se um cargo com o nome fornecido já existir, retorna uma resposta de erro HTTP 400.
     * Caso contrário, retorna a própria instância para permitir method chaining.
     *
     * >> Roteador >> [Middleware] >> Controle >> DAO
     * 
     * @param  $nomeCargo Nome do cargo a ser verificado
     * @return self Retorna a própria instância se o cargo não existir
     * @throws Response Envia resposta JSON de erro e termina execução se o cargo existir
     */
    public function hasNotCargoByName($nomeCargo): self
    {
        // Instancia o DAO (Data Access Object) para operações com a tabela de cargos
        $cargoDAO = new CargoDAO();

        // Busca um cargo no banco de dados pelo nome fornecido
        $cargo = $cargoDAO->readByName(nomeCargo: $nomeCargo);

        // Se nenhum cargo foi encontrado (não existe cargo com este nome)
        if (!isset($cargo)) {
            // Retorna a própria instância para permitir method chaining
            return $this;
        }

        // Se chegou aqui, significa que o cargo já existe
        // Cria e envia uma resposta de erro HTTP 400 (Bad Request)
        (new Response(
            success: false,
            message: "já existe um Cargo cadastrado com o nome ($nomeCargo)",
            error: [
                'code' => 'validation_error',  // Código de erro padrão
                'message' => 'Cargo cadastrado anteriormente',  // Mensagem descritiva
            ],
            httpCode: 400  // Código HTTP 400 - Bad Request
        ))->send();

        // Termina a execução do script para evitar processamento adicional
        exit();
    }
    // >> Roteador >> [Middleware] >> Controle >> DAO
    public function hasCargoById($idCargo): self
    {
        $cargoDao = new CargoDAO();
        $cargo = $cargoDao->readById(idCargo: $idCargo);
        if (!isset($cargo)) {
            (new Response(
                success: false,
                message: "Não existe um cargo com o id Fornecido",
                error: [
                    'code' => 'validation_error',  // Código de erro padrão
                    'message' => 'Cargo informado não existente',  // Mensagem descritiva
                ],
                httpCode: 400  // Código HTTP 400 - Bad Request
            ))->send();
        }
        return $this;
    }

    // >> Roteador >> [Middleware] >> Controle >> DAO
    public function hasNotCargoById($idCargo): self
    {
        $cargoDao = new CargoDAO();
        $cargo = $cargoDao->readById(idCargo: $idCargo);

        // Se o cargo EXISTIR (ou seja, não é null)
        if ($cargo !== null) {
            (new Response(
                success: false,
                message: "Já existe um cargo com o ID fornecido ($idCargo)",
                error: [
                    'code' => 'validation_error',
                    'message' => 'ID de cargo já está em uso',
                ],
                httpCode: 400
            ))->send();
            exit(); // Importante para interromper a execução
        }

        return $this;
    }


    
    /**
     * Valida o ID do cargo, verificando se ele é válido.
     *
     * O nome do método, `isValidId`, é composto por duas partes principais que tornam seu propósito claro:
     * 
     * - **`isValid`**: O prefixo `isValid` é utilizado para indicar que o método tem a função de verificar a validade de um dado, sendo uma convenção comum em métodos que realizam validações.
     * - **`Id`**: O sufixo `Id` especifica que o método está validando o "ID", no caso, o ID de um cargo.
     * 
     * O método verifica se o ID do cargo é maior que zero, retornando uma resposta de erro com código HTTP 400 caso a validação falhe.
     * Caso contrário, o método permite o encadeamento de outros métodos ao retornar o próprio objeto.
     * 
     * >> Roteador >> [Middleware] >> Controle >> DAO
     * 
     * @param $idCargo O ID do cargo a ser validado.
     * @return self Retorna o próprio objeto (para encadeamento de métodos) caso a validação seja bem-sucedida.
     */
    public function isValidId($idCargo): self
    {
        if (!isset($idCargo)) {
            (new Response(
                success: true,
                message: 'Não Foi possível buscar o cargo',
                error: [
                    'code' => 'cargo_validation_error',
                    'message' => 'O id Fornecido não é válido'
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (!is_numeric(value: $idCargo)) {
            (new Response(
                success: true,
                message: 'Não Foi possível buscar o cargo',
                error: [
                    'code' => 'cargo_validation_error',
                    'message' => 'O id Fornecedio não é um número'
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if ($idCargo <= 0) {
            (new Response(
                success: true,
                message: 'Não Foi possível buscar o cargo',
                error: [
                    'code' => 'cargo_validation_error',
                    'message' => 'O id Fornecedio não é positivo'
                ],
                httpCode: 400
            ))->send();
            exit();
        } else {
            return $this;
        }
    }


    // >> Roteador >> [Middleware] >> Controle >> DAO
    public function isValidPage($page): self
    {
        if (!is_numeric(value: $page)) {
            (new Response(
                success: false,
                message: 'A página fornecida não é um número',
                error: [
                    'cod' => 'validation_error',
                    'message' => 'ID inválido',
                ],
                httpCode: 400
            ))->send();
            exit(); // Interrompe a execução caso haja erro
        } else if ($page <= 0) {
            (new Response(
                success: false,
                message: 'Identificação da página inválida',
                error: [
                    'cod' => 'validation_error',
                    'message' => 'Página inválida',
                ],
                httpCode: 400
            ))->send();

            exit(); // Interrompe a execução caso haja erro
        }

        // Se a validação passar, retorna o próprio objeto para permitir encadeamento
        return $this;
    }

    //>> Roteador >> [Middleware] >> Controle >> DAO
    public function isValidLimit($limit): self
    {

        if (!is_numeric(value: $limit)) {
            (new Response(
                success: false,
                message: 'O limite fornecido não é um número',
                error: [
                    'cod' => 'validation_error',
                    'message' => 'Limite inválido',
                ],
                httpCode: 400
            ))->send();
            exit(); // Interrompe a execução caso haja erro
        } else if ($limit <= 0) {
            (new Response(
                success: false,
                message: 'O limete não pode ser menor ou igual a zero',
                error: [
                    'cod' => 'validation_error',
                    'message' => 'Limite inválido',
                ],
                httpCode: 400
            ))->send();
            exit(); // Interrompe a execução caso haja erro
        }
        // Se a validação passar, retorna o próprio objeto para permitir encadeamento
        return $this;
    }


}


<?php
require_once "api/src/http/Response.php";

/**
 * Classe [FuncionarioMiddleware]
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
class FuncionarioMiddleware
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
     * @param string $requestBody A string JSON contendo os dados do cargo.
     * @return stdClass Retorna um objeto `stdClass` com os dados decodificados ou gera um erro se a validação falhar.
     */
    public function stringJsonToStdClass($requestBody): stdClass
    {
        // Decodifica o JSON para um objeto stdClass
        $stdFuncionario = json_decode($requestBody);

        // Verifica se houve erro na decodificação (JSON inválido)
        if (json_last_error() !== JSON_ERROR_NONE) {
            (new Response(
                success: false,
                message: 'Cargo inválido',
                error: [
                    'codigoError' => 'validation_error',
                    'mesagem' => 'Json inválido',
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (!isset($stdFuncionario->funcionario)) {  // Verifica se o objeto "funcionario" existe
            (new Response(
                success: false,
                message: 'funcionario inválido',
                error: [
                    'codigoError' => 'validation_error',
                    'mesagem' => 'Não foi enviado o objeto funcionario',
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (!isset($stdFuncionario->funcionario->nomeFuncionario)) {  // Verifica se o atributo "nomeFuncionario" existe
            (new Response(
                success: false,
                message: 'Nome do Funcionário inválido',
                error: [
                    'codigoError' => 'validation_error',
                    'mesagem' => 'Não foi enviado o nome do Funcionario',
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (!isset($stdFuncionario->funcionario->email)) {  // Verifica se o atributo "email" existe
            (new Response(
                success: false,
                message: 'email do Funcionário inválido',
                error: [
                    'codigoError' => 'validation_error',
                    'mesagem' => 'Não foi enviado o email do Funcionario',
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (!isset($stdFuncionario->funcionario->senha)) {  // Verifica se o atributo "email" existe
            (new Response(
                success: false,
                message: 'senha do Funcionário inválida',
                error: [
                    'codigoError' => 'validation_error',
                    'mesagem' => 'Não foi enviada a senha do Funcionario',
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (!isset($stdFuncionario->funcionario->recebeValeTransporte)) {  // Verifica se o atributo "email" existe
            (new Response(
                success: false,
                message: 'recebeValeTransporte do Funcionário inválida',
                error: [
                    'codigoError' => 'validation_error',
                    'mesagem' => 'Não foi enviado se o Funcionario recebe vale transporte',
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (!isset($stdFuncionario->funcionario->cargo->idCargo)) {  // Verifica se o atributo "email" existe
            (new Response(
                success: false,
                message: 'idCargo do Funcionário inválida',
                error: [
                    'codigoError' => 'validation_error',
                    'mesagem' => 'Não foi enviado o idCargo do Funcionario',
                ],
                httpCode: 400
            ))->send();
            exit();
        }
        return $stdFuncionario;
    }

    /**
     * Valida o nome do Funcionario, verificando se ele não está vazio e tem pelo menos 3 caracteres.
     *
     * O nome do método, `validateNomeCargo`, é autoexplicativo. O termo "validate" indica que 
     * o objetivo do método é realizar uma validação e o sufixo "NomeCargo" descreve o campo que está sendo validado.
     * 
     * O método verifica se o nome do Funcinoario está vazio ou tem menos de 3 caracteres, retornando uma resposta de erro 
     * com código HTTP 400 caso a validação falhe. Caso contrário, ele retorna o próprio objeto, permitindo o encadeamento de métodos.
     * 
     * @param mixed $nomeFuncionario O nome do cargo a ser validado.
     * @return self Retorna o próprio objeto (para encadeamento de métodos) caso a validação seja bem-sucedida.
     */
    public function isValidNomeFuncionario(string $nomeFuncionario = null): self
    {
        // Verifica se o nome do cargo está vazio
        if (!isset($nomeFuncionario)) {
            (new Response(
                success: false,
                message: 'Nome do Funcionario inválido',
                error: [
                    'codigoError' => 'validation_error',
                    'message' => 'Nome não fornecido',
                ],
                httpCode: 400
            ))->send();

            exit(); // Interrompe a execução caso haja erro
        }

        $nomeFuncionario = trim(string: $nomeFuncionario);
        // Verifica se o nome do cargo tem menos de 3 caracteres
        if (strlen(string: $nomeFuncionario) < 3) {
            (new Response(
                success: false,
                message: 'Nome do Funcionario inválido',
                error: [
                    'codigoError' => 'validation_error',
                    'message' => 'O nome do Funcionario não pode estar vazio ou ter menos que 4 letras',
                ],
                httpCode: 400
            ))->send();

            exit(); // Interrompe a execução caso haja erro
        }

        // Se a validação passar, retorna o próprio objeto para permitir encadeamento
        return $this;
    }
    public function isValidId($idFuncionario): self
    {

        if (!isset($idFuncionario)) {
            (new Response(
                success: false,
                message: 'Não Foi possível buscar o cargo',
                error: [
                    'code' => 'cargo_validation_error',
                    'message' => 'O id do funcionário não é válido'
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (!is_numeric(value: $idFuncionario)) {
            (new Response(
                success: false,
                message: 'Não Foi possível buscar o cargo',
                error: [
                    'code' => 'cargo_validation_error',
                    'message' => 'O id Fornecedio não é um número'
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if ($idFuncionario <= 0) {
            (new Response(
                success: false,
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

    /**
     * Valida o endereço de e-mail, verificando se ele não está vazio e tem um formato válido.
     *
     * O nome do método, `isvalideEmail`, indica claramente sua função de validação de e-mail.
     * 
     * O método verifica se o e-mail está vazio ou não corresponde ao formato padrão de e-mails,
     * retornando uma resposta de erro com código HTTP 400 caso a validação falhe. Caso contrário,
     * retorna o próprio objeto, permitindo o encadeamento de métodos.
     * 
     * @param string $email O endereço de e-mail a ser validado.
     * @return self Retorna o próprio objeto (para encadeamento de métodos) caso a validação seja bem-sucedida.
     */
    public function isvalideEmail(string $email): self
    {
        // Verifica se o e-mail está vazio
        if (empty($email)) {
            (new Response(
                success: false,
                message: 'E-mail inválido',
                error: [
                    'codigoError' => 'validation_error',
                    'message' => 'O e-mail não pode estar vazio',
                ],
                httpCode: 400
            ))->send();

            exit(); // Interrompe a execução caso haja erro
        }

        // Verifica se o e-mail tem um formato válido
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            (new Response(
                success: false,
                message: 'E-mail inválido',
                error: [
                    'codigoError' => 'validation_error',
                    'message' => 'O formato do e-mail é inválido',
                ],
                httpCode: 400
            ))->send();

            exit(); // Interrompe a execução caso haja erro
        }

        // Se a validação passar, retorna o próprio objeto para permitir encadeamento
        return $this;
    }

    /**
     * Valida a senha, verificando se ela não está vazia, tem comprimento mínimo 
     * e atende aos critérios de complexidade.
     *
     * O método verifica:
     * 1. Se a senha não está vazia
     * 2. Se tem pelo menos 8 caracteres
     * 3. Se contém pelo menos uma letra maiúscula
     * 4. Se contém pelo menos uma letra minúscula
     * 5. Se contém pelo menos um número
     * 6. Se contém pelo menos um caractere especial
     * 
     * @param string $senha A senha a ser validada.
     * @return self Retorna o próprio objeto para encadeamento de métodos.
     */
    public function isvalideSenha(string $senha): self
    {
        // Verifica se a senha está vazia
        if (!isset($senha)) {
            (new Response(
                success: false,
                message: 'Senha inválida',
                error: [
                    'codigoError' => 'validation_error',
                    'message' => 'A senha não pode estar vazia',
                ],
                httpCode: 400
            ))->send();
            exit();
        }

        // Verifica o comprimento mínimo
        if (strlen($senha) < 8) {
            (new Response(
                success: false,
                message: 'Senha inválida',
                error: [
                    'codigoError' => 'validation_error',
                    'message' => 'A senha deve ter no mínimo 8 caracteres',
                ],
                httpCode: 400
            ))->send();
            exit();
        }

        // Verifica se contém pelo menos uma letra maiúscula
        if (!preg_match(pattern: '/[A-Z]/', subject: $senha)) {
            (new Response(
                success: false,
                message: 'Senha inválida',
                error: [
                    'codigoError' => 'validation_error',
                    'message' => 'A senha deve conter pelo menos uma letra maiúscula',
                ],
                httpCode: 400
            ))->send();
            exit();
        }

        // Verifica se contém pelo menos uma letra minúscula
        if (!preg_match('/[a-z]/', $senha)) {
            (new Response(
                success: false,
                message: 'Senha inválida',
                error: [
                    'codigoError' => 'validation_error',
                    'message' => 'A senha deve conter pelo menos uma letra minúscula',
                ],
                httpCode: 400
            ))->send();
            exit();
        }

        // Verifica se contém pelo menos um número
        if (!preg_match('/[0-9]/', $senha)) {
            (new Response(
                success: false,
                message: 'Senha inválida',
                error: [
                    'codigoError' => 'validation_error',
                    'message' => 'A senha deve conter pelo menos um número',
                ],
                httpCode: 400
            ))->send();
            exit();
        }

        // Verifica se contém pelo menos um caractere especial
        if (!preg_match('/[\W_]/', $senha)) {
            (new Response(
                success: false,
                message: 'Senha inválida',
                error: [
                    'codigoError' => 'validation_error',
                    'message' => 'A senha deve conter pelo menos um caractere especial',
                ],
                httpCode: 400
            ))->send();
            exit();
        }

        return $this;
    }

    /**
     * Valida o campo recebeValeTransporte, verificando se é um valor inteiro válido.
     *
     * O método verifica:
     * 1. Se o valor não está vazio
     * 2. Se é um valor numérico inteiro
     * 3. Se está dentro dos valores esperados (0 ou 1, por exemplo)
     * 
     * @param mixed $recebeValeTransporte O valor a ser validado.
     * @return self Retorna o próprio objeto para encadeamento de métodos.
     */
    public function isvalideRecebeValeTransporte($recebeValeTransporte): self
    {
        // Verifica se o valor está vazio
        if (!isset($recebeValeTransporte) || $recebeValeTransporte === '') {
            (new Response(
                success: false,
                message: 'Valor inválido',
                error: [
                    'codigoError' => 'validation_error',
                    'message' => 'O campo recebeValeTransporte não pode estar vazio',
                ],
                httpCode: 400
            ))->send();
            exit();
        }

        // Verifica se é um número inteiro
        if (!is_numeric(value: $recebeValeTransporte) || $recebeValeTransporte != (int) $recebeValeTransporte) {
            (new Response(
                success: false,
                message: 'Valor inválido',
                error: [
                    'codigoError' => 'validation_error',
                    'message' => 'O campo recebeValeTransporte deve ser um número inteiro',
                ],
                httpCode: 400
            ))->send();
            exit();
        }

        // Converte para inteiro
        $valor = (int) $recebeValeTransporte;

        // Verifica se está dentro dos valores esperados (0 ou 1)
        if ($valor !== 0 && $valor !== 1) {
            (new Response(
                success: false,
                message: 'Valor inválido',
                error: [
                    'codigoError' => 'validation_error',
                    'message' => 'O campo recebeValeTransporte deve ser 0 (não) ou 1 (sim)',
                ],
                httpCode: 400
            ))->send();
            exit();
        }

        return $this;
    }

    public function hasNotFuncionarioByEmail($email): self
    {
        $funcionarioDAO = new FuncionarioDAO();
        $funcionarioDAO = $funcionarioDAO->readByEmail(email: $email);

        if (!empty($funcionarioDAO)) {
            (new Response(
                success: false,
                message: 'Cargo inválido',
                error: [
                    'code' => 'validation_error',
                    'message' => "Já existe um Funcionario cadastrado com esse email [$email]"
                ],
                httpCode: 400
            ))->send();
            exit();
        }

        return $this;
    }
    public function isValidEmail($email): self
    {
        if (!isset($email)) {
            (new Response(
                success: false,
                message: 'Funcionário inválido',
                error: [
                    'code' => 'validation_error',
                    'message' => 'O email do Funcionario não foi enviado'
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (strlen(string: $email) < 5) {
            (new Response(
                success: false,
                message: 'Funcionário inválido',
                error: [
                    'code' => 'validation_error',
                    'message' => 'O email do Funcionário precisa de pelo menos 5 caracteres'
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (!filter_var(value: $email, filter: FILTER_VALIDATE_EMAIL)) {
            (new Response(
                success: false,
                message: 'Funcionário inválido',
                error: [
                    'code' => 'validation_error',
                    'message' => 'O email do Funcionário não possui um formato válido'
                ],
                httpCode: 400
            ))->send();
            exit();
        }
        return $this;
    }

    public function isValidSenha($senha): self
    {
        if (!isset($senha)) {
            (new Response(
                success: false,
                message: 'Funcionário inválido',
                error: [
                    'code' => 'validation_error',
                    'message' => 'A email do Funcionário não foi enviada'
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (strlen(string: $senha) < 8) {
            (new Response(
                success: false,
                message: 'Funcionário inválido',
                error: [
                    'code' => 'validation_error',
                    'message' => 'A senha do Funcionário precisa de pelo menos 8 caracteres'
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (!preg_match(pattern: '/[A-Z]/', subject: $senha)) {
            (new Response(
                success: false,
                message: 'Funcionário inválido',
                error: [
                    'code' => 'validation_error',
                    'message' => 'A senha do Funcionário precisa de pelo menos um maiúsculo'
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (!preg_match(pattern: '/[0-9]/', subject: $senha)) {
            (new Response(
                success: false,
                message: 'Funcionário inválido',
                error: [
                    'code' => 'validation_error',
                    'message' => 'A senha do Funcionário precisa de pelo menos um número'
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (!preg_match(pattern: '/[\W_]/', subject: $senha)) {
            (new Response(
                success: false,
                message: 'Funcionário inválido',
                error: [
                    'code' => 'validation_error',
                    'message' => 'A senha do Funcionário precisa de pelo menos um caractere especial'
                ],
                httpCode: 400
            ))->send();
            exit();
        }

        return $this;
    }

    public function isValidRecebeValeTransporte($recebeValeTransporte): self
    {
        if (!isset($recebeValeTransporte)) {
            (new Response(
                success: false,
                message: 'Funcionário inválido',
                error: [
                    'code' => 'validation_error',
                    'message' => 'O campo recebeVale Transporte do Funcionário não foi enviado'
                ],
                httpCode: 400
            ))->send();
            exit();
        } else if (!is_numeric(value: $recebeValeTransporte)) {
            (new Response(
                success: false,
                message: 'Funcionário inválido',
                error: [
                    'code' => 'validation_error',
                    'message' => 'O campo recebe Vale  do Funcionário precisa ser um número'
                ],
                httpCode: 400
            ))->send();
            exit();
        }
        $recebe = (int) $recebeValeTransporte;
        if (!($recebe == 1 || $recebe == 0)) {
            (new Response(
                success: false,
                message: 'Funcionário inválido',
                error: [
                    'code' => 'validation_error',
                    'message' => 'O campo recebe Vale  do Funcionário precisa receber 0 ou 1'
                ],
                httpCode: 400
            ))->send();
            exit();
        }
        return $this;
    }


    public function isValidePage(int $page): self
    {
        return $this;
    }
    public function isValideLimit(int $limit): self
    {
        return $this;
    }


}


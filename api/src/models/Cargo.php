<?php

declare(strict_types=1);

/**
 * Classe [Cargo]
 * 
 * Implementa JsonSerializable para permitir serialização em JSON
 * Essa classe representa a tabela Cargo no banco de dados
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
 
class Cargo implements JsonSerializable
{

    public function __construct(
        private ?int $idCargo = null,
        private string $nomeCargo = "",
    ) {
    }


    /**
     * Serializa o objeto para formato JSON
     * @return array Array associativo com os dados do cargo
     */
    public function jsonSerialize(): array
    {
        // Retorna um array com os dados do cargo para conversão em JSON
        return [
            'idCargo' => $this->idCargo,    // Inclui o ID do cargo
            'nomeCargo' => $this->nomeCargo // Inclui o nome do cargo
        ];
    }

    /**
     * Obtém o ID do cargo
     * @return int ID do cargo
     */
    public function getIdCargo(): int|null
    {
        // Retorna o valor atual do ID
        return $this->idCargo;
    }

    /**
     * Define o ID do cargo
     * @param int $idCargo ID do cargo
     */
    public function setIdCargo(int $idCargo): self
    {
        // Atribui o novo valor ao ID
        $this->idCargo = $idCargo;
        return $this;
    }

    /**
     * Obtém o nome do cargo
     * @return string Nome do cargo
     */
    public function getNomeCargo(): string
    {
        // Retorna o nome atual do cargo
        return $this->nomeCargo;
    }

    /**
     * Define o nome do cargo
     * @param string $nomeCargo Nome do cargo
     */
    public function setNomeCargo(string $nomeCargo): self
    {
        // Atribui o novo nome ao cargo
        $this->nomeCargo = $nomeCargo;
        return $this;
    }
}

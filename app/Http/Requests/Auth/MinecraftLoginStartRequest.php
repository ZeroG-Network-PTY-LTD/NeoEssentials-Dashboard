<?php

namespace App\Http\Requests\Auth;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;

class MinecraftLoginStartRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            // Java names are 3-16 of [A-Za-z0-9_]; the extra room and "." cover Bedrock
            // (Floodgate-style) names. The mod decides who is really online.
            'minecraft_name' => ['required', 'string', 'max:32', 'regex:/^[A-Za-z0-9_.]+$/'],
        ];
    }

    public function messages(): array
    {
        return [
            'minecraft_name.regex' => 'A Minecraft name only has letters, numbers and underscores.',
        ];
    }

    /**
     * This endpoint is called by fetch from the login page and always answers JSON. The app only
     * renders exceptions as JSON under api/* (bootstrap/app.php), so without this a bad name
     * would come back as a redirect.
     */
    protected function failedValidation(Validator $validator): void
    {
        throw new HttpResponseException(response()->json([
            'status' => 'error',
            'code' => 'invalid',
            'message' => $validator->errors()->first(),
        ], 422));
    }
}

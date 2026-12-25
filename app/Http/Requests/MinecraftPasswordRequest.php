<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;

/**
 * Set, change or remove the optional dashboard password of a Minecraft-linked account. The
 * mod owns the password and checks the current one itself; this only checks the shape. The
 * current password is required when this app knows the account has one, and sent along
 * whenever it is filled in, so an account whose state is not known yet still works.
 */
class MinecraftPasswordRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null && $this->user()->mc_uuid !== null;
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $current = $this->user()?->mod_has_password === true ? 'required' : 'nullable';

        $rules = ['current_password' => [$current, 'string', 'max:255']];

        if ($this->isMethod('PUT')) {
            // The mod's own minimum is 8 characters.
            $rules['password'] = ['required', 'string', Password::min(8), 'confirmed'];
        }

        return $rules;
    }
}
